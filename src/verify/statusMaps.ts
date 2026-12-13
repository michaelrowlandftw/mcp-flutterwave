import type { ApiVersion } from '../config/apiVersion.js';
import { loadStatusLifecycle, type StatusLifecycle } from '../spec/runtimeSpec.js';

export type NormalisedStatus = 'pending' | 'successful' | 'failed' | 'reversed' | 'unknown';
export type StatusObject = 'collection' | 'order' | 'payout' | 'refund' | 'settlement';

type StatusMap = Record<string, Exclude<NormalisedStatus, 'unknown'>>;

/**
 * v3 finality comes from the runtime spec (`x-status-lifecycle`, candidate `+20261213` and later), built
 * from measured Test Mode and production answers: each listed value is initiated, in progress or final.
 * A value that is not final maps to pending; a value the spec does not list maps to unknown (never final,
 * never success). The spec says whether a status is final, not whether it paid, so V3_OUTCOME below names
 * the outcome of each final value; a final value with no outcome there maps to unknown, and a test
 * fails until it is named. Matching is exact: v3 collections are lower case, v3 transfers upper case.
 */
const V3_COMPONENT: Partial<Record<StatusObject, string>> = {
  collection: 'TransactionStatus',
  payout: 'TransferStatus',
  refund: 'RefundStatus',
};

/** Outcome of each final v3 value. Refunds have no failed status (guide section 3): every final refund paid. */
export const V3_OUTCOME: Partial<Record<StatusObject, (value: string) => 'successful' | 'failed' | undefined>> = {
  collection: (v) => ({ successful: 'successful', failed: 'failed', voided: 'failed' } as const)[v as 'successful'],
  payout: (v) => ({ SUCCESSFUL: 'successful', FAILED: 'failed' } as const)[v as 'SUCCESSFUL'],
  refund: () => 'successful',
};

/** v3 values the spec does not have, kept by hand with their reason. */
const V3_EXTRA: Record<StatusObject, StatusMap> = {
  collection: {},
  order: {},
  // Not in the docs or the spec. A transfer can be reversed after it succeeded.
  payout: { REVERSED: 'reversed' },
  refund: {},
  // Settlements have no lifecycle in the spec yet.
  settlement: { completed: 'successful', pending: 'pending' },
};

export function v3MapsFrom(lifecycle: StatusLifecycle): Record<StatusObject, StatusMap> {
  const maps = {} as Record<StatusObject, StatusMap>;
  for (const object of Object.keys(V3_EXTRA) as StatusObject[]) {
    const map: StatusMap = {};
    const component = V3_COMPONENT[object];
    for (const [value, entry] of Object.entries(component ? lifecycle[component] ?? {} : {})) {
      if (!entry.final) map[value] = 'pending';
      else {
        const outcome = V3_OUTCOME[object]?.(value);
        if (outcome) map[value] = outcome; // a final value with no named outcome stays unknown
      }
    }
    maps[object] = { ...map, ...V3_EXTRA[object] };
  }
  return maps;
}

const V3 = v3MapsFrom(loadStatusLifecycle());

/** v4 values, from the documented "allowed values" (developer docs, 12 Nov 2026). */
const V4: Record<StatusObject, StatusMap> = {
  collection: { succeeded: 'successful', pending: 'pending', failed: 'failed', voided: 'failed' },
  order: {
    completed: 'successful',
    pending: 'pending',
    authorized: 'pending',
    'partially-completed': 'pending',
    voided: 'failed',
    failed: 'failed',
  },
  payout: {
    NEW: 'pending',
    PENDING: 'pending',
    INITIATED: 'pending',
    SUCCESSFUL: 'successful',
    FAILED: 'failed',
    CANCELLED: 'failed',
    // Not in the retrieve enum; v4 sends a transfer.reversal webhook.
    REVERSED: 'reversed',
  },
  refund: {
    new: 'pending',
    pending: 'pending',
    requires_action: 'pending',
    succeeded: 'successful',
    completed: 'successful',
    failed: 'failed',
    cancelled: 'failed',
  },
  settlement: {
    'disburse-pending': 'pending',
    pending: 'pending',
    reviewed: 'pending',
    approved: 'pending',
    processing: 'pending',
    flagged: 'pending',
    'on-hold': 'pending',
    completed: 'successful',
    'completed-offline': 'successful',
    failed: 'failed',
  },
};

export const STATUS_MAPS: Record<ApiVersion, Record<StatusObject, StatusMap>> = { v3: V3, v4: V4 };

/**
 * Map a raw status to the shared set. Anything not listed for that version and
 * object is "unknown", which callers must treat as pending, never as success.
 */
export function normaliseStatus(
  version: ApiVersion,
  object: StatusObject,
  raw: unknown,
): { normalised: NormalisedStatus; raw: unknown } {
  const map = STATUS_MAPS[version][object];
  const normalised =
    typeof raw === 'string' && Object.prototype.hasOwnProperty.call(map, raw) ? map[raw] : 'unknown';
  return { normalised, raw };
}
