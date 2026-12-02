import { describe, expect, it } from 'vitest';
import { railsFor, related, scope, statusNote, STATUS_URL } from '../verify/statusPage.js';
import { callOperation } from '../tools/generic.js';

/** Status page check on unexpected failures (2026-12-02). */
const LIVE = { FLW_SECRET_KEY: 'FLWSECK-live-x', FLW_API_VERSION: 'v3' } as NodeJS.ProcessEnv;
const TEST = { FLW_SECRET_KEY: 'FLWSECK_TEST-x', FLW_API_VERSION: 'v3' } as NodeJS.ProcessEnv;

const page = (incidents: unknown[]) =>
  (async (url: string) => {
    expect(url).toBe(STATUS_URL);
    return new Response(JSON.stringify({ incidents }));
  }) as unknown as typeof fetch;

describe('incident scope', () => {
  it('reads currency and rail from the title and components', () => {
    const s = scope({ name: '[NGN] Service Alert: Intermittent Disruption to Card Payments', components: [{ name: 'Collections APIs' }] });
    expect([...s.currencies]).toEqual(['NGN']);
    expect(s.rails.has('cards')).toBe(true);
    expect(s.rails.has('collections')).toBe(false);
    expect(scope({ name: 'Service Restored: Intermittent Disruption on Send' }).api).toBe(false);
  });

  it('matches only a compatible currency and rail', () => {
    const cards = scope({ name: '[NGN] Service Alert: Card Payments Affected' });
    expect(related(cards, 'NGN', railsFor('/v3/charges', 'card'))).toBe(true);
    expect(related(cards, 'GHS', railsFor('/v3/charges', 'card'))).toBe(false);
    expect(related(cards, 'NGN', railsFor('/v3/transfers'))).toBe(false);
    const general = scope({ name: 'Service Restored: Processing Delays on Payments' });
    expect(related(general, 'KES', railsFor('/v3/charges', 'mpesa'))).toBe(true);
  });
});

describe('statusNote', () => {
  it('does not check in Test Mode, which is never announced', async () => {
    let called = false;
    const note = await statusNote('NGN', new Set(['cards']), (async () => {
      called = true;
      return new Response('{}');
    }) as unknown as typeof fetch, TEST);
    expect(called).toBe(false);
    expect(note?.checked).toBe(false);
    expect(note?.note).toMatch(/Test Mode outages are never announced/);
  });

  it('names a matching open incident in live mode', async () => {
    const note = await statusNote('NGN', railsFor('/v3/charges', 'card'), page([
      { name: '[NGN] Service Alert: Card Payments Affected', status: 'investigating', created_at: '2026-12-02T08:00:00Z', shortlink: 'https://stspg.io/x' },
      { name: '[GHS] Service Alert: Processing Delays on Payouts', status: 'investigating' },
    ]), LIVE);
    expect(note?.open_incidents?.map((i) => i.name)).toEqual(['[NGN] Service Alert: Card Payments Affected']);
  });

  it('says that no incident proves nothing, and that an unreadable page proves nothing either', async () => {
    const none = await statusNote('NGN', new Set(['cards']), page([]), LIVE);
    expect(none?.note).toMatch(/not proof that nothing is wrong/);
    const broken = await statusNote('NGN', new Set(['cards']), (async () => {
      throw new Error('down');
    }) as unknown as typeof fetch, LIVE);
    expect(broken?.checked).toBe(false);
    expect(broken?.note).toMatch(/could not be read/);
  });

  it('can be turned off', async () => {
    expect(await statusNote('NGN', new Set(), page([]), { ...LIVE, FLW_STATUS_CHECK: 'false' })).toBeUndefined();
  });
});

describe('generic tools add the note on unexpected failures only', () => {
  it('adds it to a gateway failure and not to a success', async () => {
    const body = { account_bank: '044', account_number: '1', amount: 10, currency: 'NGN' };
    const failed = await callOperation('money', { operation_id: 'initiateTransfer', body }, (async () => new Response('<html>502</html>', { status: 502 })) as unknown as typeof fetch);
    expect(failed.content.some((c) => c.text.includes('flutterwave_status_page'))).toBe(true);
    const ok = await callOperation('read', { operation_id: 'verifyTransaction', path_params: { id: 1 } }, (async () => new Response('{"status":"success"}')) as unknown as typeof fetch);
    expect(ok.content.some((c) => c.text.includes('flutterwave_status_page'))).toBe(false);
  });

  it('adds it to a "maintenance" refusal', async () => {
    const out = await callOperation('read', { operation_id: 'verifyTransaction', path_params: { id: 1 } }, (async () =>
      new Response('{"status":"error","message":"Payment type undergoing maintenance"}', { status: 400 })) as unknown as typeof fetch);
    expect(out.content.some((c) => c.text.includes('flutterwave_status_page'))).toBe(true);
  });
});
