import { isLive } from '../tools/confirm.js';

/**
 * When a call fails unexpectedly, say whether Flutterwave has announced an open incident for that currency and rail
 * on https://status.flutterwave.com, so the person is told "Flutterwave has an open incident" instead of being
 * sent to debug their integration.
 *
 * - Production only: Test Mode downtime is never announced, so in Test Mode nothing is fetched and the note says so.
 * - Only on failure (a 5xx, an unclear outcome or a "maintenance" answer), one public GET with a short timeout.
 * - No open incident is not proof that nothing is wrong: production failures have been measured that were never
 *   announced. The note says so.
 * - FLW_STATUS_CHECK=false turns it off.
 *
 * Currency and rail are read from incident titles such as "[NGN] Service Alert: ... Card Payments"; the rules are
 * the same as the test suite's, which measures them against its own production incidents.
 */

export const STATUS_URL = 'https://status.flutterwave.com/api/v2/incidents/unresolved.json';

const CURRENCY = /\b(NGN|GHS|KES|UGX|TZS|RWF|ZMW|XOF|XAF|ZAR|EGP|USD|EUR|GBP|MWK|SLL|CAD)\b/g;
const RAILS: Array<[string, RegExp]> = [
  ['cards', /card|mastercard|visa|\bbin\b/i],
  ['ussd', /ussd/i],
  ['bank_transfer', /inward bank transfer|bank transfer payment|pwbt|pay with bank transfer/i],
  ['mobile_money', /mobile money|mobile wallet|momo|m-pesa|mpesa|orange|mtn mobile/i],
  ['payouts', /payout|transfers?\b|name enquiry|recipient account verification|ghipss/i],
  ['bills', /airtime|bill|voucher/i],
  ['balances', /balance|statement|wallet balances/i],
  ['settlements', /settlement/i],
  ['otp', /\botp\b/i],
  ['collections', /collection|incoming payments|payment initiation|payment processing|payments\b/i],
];
const NOT_API = /\bsend app\b|\bon send\b|\bsend payments\b|\(send|\bf4b\b|dashboard|website|login/i;
const COMPONENT_RAILS: Record<string, string> = {
  'collections apis': 'collections',
  'payouts apis': 'payouts',
  'bill payments (airtime)': 'bills',
  'otp services': 'otp',
};
const PAYMENT_RAILS = ['cards', 'ussd', 'bank_transfer', 'mobile_money'];

export type Incident = { name?: string; status?: string; created_at?: string; shortlink?: string; components?: Array<{ name?: string }> };
export type Scope = { currencies: Set<string>; rails: Set<string>; api: boolean };

export function scope(incident: Incident): Scope {
  const name = String(incident.name ?? '');
  const currencies = new Set([...name.matchAll(CURRENCY)].map((m) => m[1]));
  const rails = new Set(RAILS.filter(([, rx]) => rx.test(name)).map(([r]) => r));
  for (const c of incident.components ?? []) {
    const r = COMPONENT_RAILS[String(c?.name ?? '').toLowerCase()];
    if (r) rails.add(r);
  }
  if (PAYMENT_RAILS.some((r) => rails.has(r))) rails.delete('collections');
  return { currencies, rails, api: !NOT_API.test(name) };
}

/** True when an incident could explain a failure of this currency and rail (an empty side means any). */
export function related(s: Scope, currency: string | undefined, rails: Set<string>): boolean {
  if (!s.api) return false;
  if (s.currencies.size && currency && !s.currencies.has(currency)) return false;
  if (s.rails.size && rails.size && ![...s.rails].some((r) => rails.has(r))) return false;
  return true;
}

/** The rails a V3 path touches. Charges and verifies count as every payment rail; a charge type narrows it. */
export function railsFor(path: string, chargeType?: string): Set<string> {
  if (/\/v3\/(transfers|bulk-transfers|beneficiaries|accounts\/resolve|payout-subaccounts)/.test(path)) return new Set(['payouts']);
  if (/\/v3\/(bills|billers|bill-)/.test(path)) return new Set(['bills']);
  if (/\/v3\/(balances|wallet)/.test(path)) return new Set(['balances']);
  if (/\/v3\/settlements/.test(path)) return new Set(['settlements']);
  if (/\/v3\/(charges|transactions|payments|tokenized-charges|validate-charge|refunds|virtual-account)/.test(path)) {
    const t = chargeType ?? '';
    if (t === 'card' || path.includes('tokenized')) return new Set(['cards', 'collections']);
    if (t === 'ussd') return new Set(['ussd', 'collections']);
    if (t === 'bank_transfer' || path.includes('virtual-account')) return new Set(['bank_transfer', 'collections']);
    if (/mobile_money|mpesa/.test(t)) return new Set(['mobile_money', 'collections']);
    return new Set(['collections', ...PAYMENT_RAILS]);
  }
  return new Set();
}

export type StatusNote = {
  checked: boolean;
  open_incidents?: Array<{ name?: string; status?: string; since?: string; link?: string }>;
  note: string;
};

const LIMIT =
  'No open incident is not proof that nothing is wrong: failures have been measured that were never announced.';

export async function statusNote(
  currency: string | undefined,
  rails: Set<string>,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<StatusNote | undefined> {
  if (env.FLW_STATUS_CHECK === 'false') return undefined;
  if (!isLive(env)) {
    return {
      checked: false,
      note: 'Test Mode outages are never announced on status.flutterwave.com, so the status page was not checked.',
    };
  }
  try {
    const res = await fetchImpl(STATUS_URL, { signal: AbortSignal.timeout(3_000), headers: { Accept: 'application/json' } });
    const body = (await res.json()) as { incidents?: Incident[] };
    const hits = (body.incidents ?? []).filter((i) => related(scope(i), currency, rails));
    if (!hits.length) return { checked: true, open_incidents: [], note: `No open incident on status.flutterwave.com for this currency and rail. ${LIMIT}` };
    return {
      checked: true,
      open_incidents: hits.map((i) => ({ name: i.name, status: i.status, since: i.created_at, link: i.shortlink })),
      note: 'Flutterwave has announced an open incident that may explain this failure. Tell the person, and wait for it to be resolved before retrying.',
    };
  } catch {
    return { checked: false, note: 'status.flutterwave.com could not be read. Check it by hand before debugging further.' };
  }
}
