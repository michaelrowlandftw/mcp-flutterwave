/**
 * Contract tests of the spec-driven v3 tools (src/tools/generic.ts) against Test Mode. They run only when
 * FLW_SANDBOX_SECRET_KEY holds a test key (FLWSECK_TEST...), and are skipped otherwise:
 *
 *   FLW_SANDBOX_SECRET_KEY=FLWSECK_TEST-... npm run test:contract
 *
 * A live key is refused before any call. Writes are Test Mode only: one mocked transfer (reference suffix
 * _PMCKDU_1, Flutterwave's documented Test Mode success mock) and one account resolution. These runs are the
 * condition for removing the hand-written v3 tools (README, "Spec-driven tools").
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';

const KEY = process.env.FLW_SANDBOX_SECRET_KEY;
const isTestKey = !!KEY && KEY.startsWith('FLWSECK_TEST');

type Out = { content: Array<{ text: string }>; isError?: boolean };
const first = (o: Out) => JSON.parse(o.content[0].text);
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!isTestKey)('v3 spec-driven tools, Test Mode contract', () => {
  let call: (cls: string, args: Record<string, unknown>) => Promise<Out>;
  let loadSpec: () => { ops: Map<string, unknown> };

  beforeAll(async () => {
    process.env.FLW_API_VERSION = 'v3';
    process.env.FLW_SECRET_KEY = KEY;
    vi.resetModules();
    const generic = await import('../../tools/generic.js');
    const spec = await import('../../spec/runtimeSpec.js');
    call = generic.callOperation as unknown as typeof call;
    loadSpec = spec.loadSpec;
  });

  it('loads the runtime spec', () => {
    expect(loadSpec().ops.size).toBeGreaterThan(80);
  });

  it('reads a transaction list and verifies a successful transaction by id', async () => {
    const list = first(await call('read', { operation_id: 'getMultipleTransactions', query: { from: daysAgo(30), to: today(), status: 'successful' } }));
    expect(list.http).toBe(200);
    const tx = (list.body?.data ?? [])[0];
    expect(tx, 'Test Mode has a successful transaction in the last 30 days').toBeTruthy();
    const verified = first(await call('read', { operation_id: 'verifyTransaction', path_params: { id: tx.id } }));
    expect(verified.http).toBe(200);
    expect(verified.body.data.id).toBe(tx.id);
    expect(verified.body.data.status).toBe('successful');
  }, 60_000);

  it('refuses before sending: wrong class, unknown parameter, raw card data', async () => {
    const wrong = await call('read', { operation_id: 'initiateTransfer', body: { amount: 1 } });
    expect(wrong.isError).toBe(true);
    expect(wrong.content[0].text).toMatch(/move_money_flutterwave_api.*Nothing was sent/);
    const unknown = await call('read', { operation_id: 'getMultipleTransactions', query: { no_such_filter: 1 } });
    expect(unknown.content[0].text).toMatch(/Unknown query parameter.*Nothing was sent/);
    const card = await call('money', { operation_id: 'initiateCharge', query: { type: 'mobile_money_ghana' }, body: { card_number: '4', amount: 1 } });
    expect(card.content[0].text).toMatch(/raw card data/);
  });

  it('creates a mocked transfer once and finds it by reference', async () => {
    const reference = `mcp_generic_${Date.now()}_PMCKDU_1`;
    const body = {
      account_bank: '044', account_number: '0690000040', amount: 100, currency: 'NGN', debit_currency: 'NGN',
      narration: 'mcp generic contract', reference,
    };
    const created = first(await call('money', { operation_id: 'initiateTransfer', body }));
    expect(created.http).toBe(200);
    expect(created.body.data.reference).toBe(reference);
    const again = first(await call('money', { operation_id: 'initiateTransfer', body }));
    expect(again.http).toBeGreaterThanOrEqual(400); // a reused reference is refused, so nothing is paid twice
    const found = first(await call('read', { operation_id: 'fetchAllTransfers', query: { reference } }));
    expect((found.body.data ?? []).filter((t: { reference: string }) => t.reference === reference)).toHaveLength(1);
  }, 90_000);

  it('sends an identity operation (account resolution)', async () => {
    const out = first(await call('identity', { operation_id: 'resolveAccountDetails', body: { account_number: '0690000040', account_bank: '044' } }));
    if (out.status === 'unknown') {
      // Test Mode account resolution has answered 503 after about 28 s since 2026-11-25 (the test suite's monitor).
      // The tool must then report the outcome as unknown with the lookup advice, never as a failure or a success.
      console.warn(`resolveAccountDetails: no clear answer from Test Mode (${out.reason})`);
      expect(out.next_step).toMatch(/Do not send it again/);
      return;
    }
    expect([200, 400]).toContain(out.http); // Test Mode resolves this account; a 400 still shows the request was well formed
    expect(out.body.status).toBeDefined();
  }, 90_000);
});
