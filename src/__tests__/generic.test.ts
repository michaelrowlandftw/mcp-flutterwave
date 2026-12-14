import { describe, expect, it } from 'vitest';
import { buildRequest, loadSpec, operation, type Operation } from '../spec/runtimeSpec.js';
import { callOperation, GENERIC_TOOLS } from '../tools/generic.js';
import { annotationsFor, CONFIRMED_WRITES, isClassified, isReadOnlyTool, MONEY_MOVING } from '../config/toolSafety.js';
import { capError } from '../tools/confirm.js';

/** Spec-driven tools (parity with Paystack's MCP server, 2026-12-01). */
describe('runtime spec', () => {
  const { ops, version } = loadSpec();

  it('loads every classified operation of the candidate spec', () => {
    expect(version).toMatch(/candidate/);
    expect(ops.size).toBeGreaterThan(80);
    expect(operation('initiateTransfer').class).toBe('money');
    expect(operation('refundTransaction').class).toBe('money');
    expect(operation('resolveAccountDetails').class).toBe('identity');
    // BVN results carry identity data: only the restricted BVN tools reach them (Security, DX-RFC-001)
    expect(() => operation('initiateBVNConsent')).toThrow(/initiate_bvn_verification/);
    expect(() => operation('verifyBVNConsent')).toThrow(/get_bvn_details/);
    expect(ops.has('verifyBVNConsent')).toBe(false);
    expect([...ops.values()].filter((o) => o.method === 'GET').every((o) => o.class === 'read')).toBe(true);
  });

  it('carries no raw card operation, field or charge type', () => {
    expect(ops.has('tokenizeCard')).toBe(false);
    const text = JSON.stringify([...ops.values()]);
    for (const field of ['"card_number"', '"cvv"', '"pin"']) expect(text).not.toContain(field);
    const type = operation('initiateCharge').parameters.find((p) => p.name === 'type');
    expect(type?.schema?.enum).not.toContain('card');
  });

  it('carries no evidence or examples (it is the public build)', () => {
    const text = JSON.stringify([...ops.values()]);
    for (const key of ['x-evidence', 'x-observed', 'x-disparities', '"example"', '"rule"']) expect(text).not.toContain(key);
  });
});

describe('buildRequest', () => {
  it('fills path parameters and refuses dot segments', () => {
    const op = operation('verifyTransaction');
    expect(buildRequest(op, { path_params: { id: 123 } }).url).toBe('https://api.flutterwave.com/v3/transactions/123/verify');
    expect(() => buildRequest(op, { path_params: { id: '..' } })).toThrow();
    expect(() => buildRequest(op, {})).toThrow(/required/);
  });

  it('refuses unknown query parameters, wrong enums and missing required ones', () => {
    expect(() => buildRequest(operation('getMultipleTransactions'), { query: { nope: 1 } })).toThrow(/Unknown query parameter/);
    const charge = operation('initiateCharge');
    expect(() => buildRequest(charge, { query: { type: 'card' }, body: {} })).toThrow(/must be one of/);
    expect(() => buildRequest(charge, { body: {} })).toThrow(/"type" is required/);
  });

  it('checks required fields across a union: one branch must be complete', () => {
    // The candidate spec from +20261211 splits POST /v3/transfers into a local and an international body
    const transfer: Operation = {
      operationId: 'initiateTransfer', method: 'POST', path: '/v3/transfers', tags: [], class: 'money',
      parameters: [], bodyRequired: true,
      body: {
        anyOf: [
          { type: 'object', 'x-transfer-kind': 'local', required: ['account_bank', 'account_number', 'amount'] },
          { type: 'object', 'x-transfer-kind': 'international', required: ['amount', 'currency', 'meta'] },
        ],
      },
    };
    const local = { account_bank: '044', account_number: '0690000031', amount: 100, currency: 'NGN', reference: 'r1' };
    expect(buildRequest(transfer, { body: local }).body).toEqual(local);
    const intl = { amount: 10, currency: 'USD', meta: [{ beneficiary_country: 'US' }], reference: 'r2' };
    expect(buildRequest(transfer, { body: intl }).body).toEqual(intl);
    expect(() => buildRequest(transfer, { body: { amount: 100 } })).toThrow(
      'Missing required body fields for every kind of body: local needs account_bank, account_number; international needs currency, meta.',
    );
    // a branch without a kind marker is named by position
    const unnamed: Operation = { ...transfer, body: { oneOf: [{ required: ['a'] }, { required: ['b'] }] } };
    expect(() => buildRequest(unnamed, { body: {} })).toThrow(/branch 1 needs a; branch 2 needs b/);
    // a plain schema is checked as before
    const plain: Operation = { ...transfer, body: { type: 'object', required: ['amount'] } };
    expect(() => buildRequest(plain, { body: {} })).toThrow('Missing required body fields: amount.');
  });

  it('leaves the charge union as it was: some charge types state no required fields', () => {
    const charge = operation('initiateCharge');
    expect(buildRequest(charge, { query: { type: 'mobile_money_ghana' }, body: { network: 'MTN' } }).method).toBe('POST');
  });

  it('refuses raw card data anywhere in the body', () => {
    const op = operation('initiateCharge');
    expect(() => buildRequest(op, { query: { type: 'mobile_money_ghana' }, body: { meta: { card_number: '4' } } })).toThrow(/raw card/);
    expect(() => buildRequest(op, { query: { type: 'mobile_money_ghana' }, body: { client: 'x' } })).toThrow(/raw card/);
  });
});

describe('callOperation', () => {
  const fakeFetch = (status: number, body: string) =>
    (async () => new Response(body, { status })) as unknown as typeof fetch;

  it('refuses an operation of another class before sending', async () => {
    let sent = false;
    const out = await callOperation('read', { operation_id: 'initiateTransfer', body: {} }, (async () => {
      sent = true;
      return new Response('{}');
    }) as unknown as typeof fetch);
    expect(sent).toBe(false);
    expect(out.isError).toBe(true);
    expect(out.content[0].text).toContain(GENERIC_TOOLS.money);
  });

  it('returns the answer of a read', async () => {
    const out = await callOperation('read', { operation_id: 'verifyTransaction', path_params: { id: 1 } }, fakeFetch(200, '{"status":"success"}'));
    expect(out.isError).toBeUndefined();
    expect(JSON.parse(out.content[0].text).body.status).toBe('success');
  });

  it('reports a write that got no clear answer as unknown, never as failed', async () => {
    const body = { account_bank: '044', account_number: '1', amount: 10, currency: 'NGN', meta: {} };
    const gateway = await callOperation('money', { operation_id: 'initiateTransfer', body }, fakeFetch(502, '<html>Bad gateway</html>'));
    expect(JSON.parse(gateway.content[0].text).status).toBe('unknown');
    const thrown = await callOperation('money', { operation_id: 'initiateTransfer', body }, (async () => {
      throw new Error('timeout');
    }) as unknown as typeof fetch);
    expect(JSON.parse(thrown.content[0].text).next_step).toMatch(/Do not send it again/);
  });
});

describe('tool policy for the generic tools', () => {
  it('classifies each one, so read-only mode, confirmation and caps apply by name', () => {
    for (const name of Object.values(GENERIC_TOOLS)) expect(isClassified(name)).toBe(true);
    expect(isReadOnlyTool(GENERIC_TOOLS.read)).toBe(true);
    expect(isReadOnlyTool(GENERIC_TOOLS.write)).toBe(false);
    expect(MONEY_MOVING.has(GENERIC_TOOLS.money)).toBe(true);
    expect(CONFIRMED_WRITES.has(GENERIC_TOOLS.write)).toBe(true);
    expect(CONFIRMED_WRITES.has(GENERIC_TOOLS.identity)).toBe(true);
    expect(annotationsFor(GENERIC_TOOLS.write).destructiveHint).toBe(true);
  });

  it('applies the amount cap to the body of a money operation', () => {
    const env = { FLW_MAX_AMOUNT_NGN: '1000', FLW_SECRET_KEY: 'FLWSECK_TEST-x' } as NodeJS.ProcessEnv;
    const tool = GENERIC_TOOLS.money;
    expect(capError({ body: { amount: 500, currency: 'NGN' } }, env, tool)).toBeNull();
    expect(capError({ body: { amount: 5000, currency: 'NGN' } }, env, tool)).toMatch(/above the cap/);
    expect(capError({ operation_id: 'retryTransfer' }, env, tool)).toMatch(/no amount/);
  });
});
