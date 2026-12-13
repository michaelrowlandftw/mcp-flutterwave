import type { ApiVersion } from '../config/apiVersion.js';
import { loadStatusLifecycle, type Outcome, type StatusLifecycle } from '../spec/runtimeSpec.js';

export type NormalisedStatus = 'pending' | 'successful' | 'failed' | 'reversed' | 'unknown';
export type StatusObject = 'collection' | 'order' | 'payout' | 'refund' | 'settlement';

type StatusMap = Record<string, Exclude<NormalisedStatus, 'unknown'>>;

/**
 * v3 statuses come from the runtime spec (`x-status-lifecycle`, candidate `+20261213` and later), built from
 * measured Test Mode and production answers: each listed value is initiated, in progress or final, and a final
 * value names its outcome (paid, not-paid, reversed). Not final maps to pending; a value the spec does not list,
 * or a final value without an outcome, maps to unknown (never final, never success). No v3 status is kept here:
 * transactions, transfers, refunds and settlements all come from the spec (v3 has no order object). Matching is
 * exact: v3 collections are lower case, v3 transfers upper case.
 */
const V3_COMPONENT: Partial<Record<StatusObject, string>> = {
  collection: 'TransactionStatus',
  payout: 'TransferStatus',
  refund: 'RefundStatus',
  settlement: 'SettlementStatus',
};

const FROM_OUTCOME: Record<Outcome, Exclude<NormalisedStatus, 'unknown' | 'pending'>> = {
  paid: 'successful',
  'not-paid': 'failed',
  reversed: 'reversed',
};

export function v3MapsFrom(lifecycle: StatusLifecycle): Record<StatusObject, StatusMap> {
  const maps = {} as Record<StatusObject, StatusMap>;
  for (const object of ['collection', 'order', 'payout', 'refund', 'settlement'] as StatusObject[]) {
    const map: StatusMap = {};
    const component = V3_COMPONENT[object];
    for (const [value, entry] of Object.entries(component ? lifecycle[component] ?? {} : {})) {
      if (!entry.final) map[value] = 'pending';
      else if (entry.outcome) map[value] = FROM_OUTCOME[entry.outcome]; // a final value with no outcome stays unknown
    }
    maps[object] = map;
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
