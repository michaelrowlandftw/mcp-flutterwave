import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { normaliseStatus, v3MapsFrom, type StatusObject } from '../verify/statusMaps.js';
import { loadStatusLifecycle, parseStatusLifecycle } from '../spec/runtimeSpec.js';

/**
 * RFC DX-RFC-001 open item 6.6: status logic replayed against real values. The fixture is the older
 * enum list (+20261122); finality now comes from the runtime spec (second describe).
 * The fixture holds the status enums of the candidate V3 spec, which were built
 * from measured Test Mode and production responses (each value lists its source).
 */
const fixture = JSON.parse(
  readFileSync(fileURLToPath(new URL('./fixtures/candidate-v3-status-enums.json', import.meta.url)), 'utf8'),
) as { enums: Record<string, { enum: string[]; 'x-sources': Record<string, string[]> }> };

const OBJECT_FOR: Record<string, StatusObject> = {
  TransactionStatus: 'collection',
  TransferStatus: 'payout',
  RefundStatus: 'refund',
  SettlementStatus: 'settlement',
};

describe('v3 status maps against the candidate spec enums', () => {
  for (const [schema, object] of Object.entries(OBJECT_FOR)) {
    it(`maps every ${schema} value (${object})`, () => {
      const values = fixture.enums[schema].enum;
      expect(values.length).toBeGreaterThan(0);
      const unmapped = values.filter((v) => normaliseStatus('v3', object, v).normalised === 'unknown');
      expect(unmapped).toEqual([]);
    });
  }

  it('treats pending and NEW as not final, and only successful values as paid', () => {
    expect(normaliseStatus('v3', 'collection', 'pending').normalised).toBe('pending');
    expect(normaliseStatus('v3', 'collection', 'voided').normalised).toBe('failed');
    expect(normaliseStatus('v3', 'payout', 'NEW').normalised).toBe('pending');
    // Open enums: a value the spec does not list is unknown, never success.
    expect(normaliseStatus('v3', 'collection', 'completed').normalised).toBe('unknown');
    expect(normaliseStatus('v3', 'payout', 'successful').normalised).toBe('unknown');
  });

  it('a plain completed refund is not paid; a completed-<method> refund is', () => {
    expect(normaliseStatus('v3', 'refund', 'completed').normalised).toBe('pending');
    expect(normaliseStatus('v3', 'refund', 'completed-momo').normalised).toBe('successful');
    expect(normaliseStatus('v3', 'refund', 'error').normalised).toBe('unknown');
    expect(normaliseStatus('v3', 'refund', 'failed').normalised).toBe('unknown');
  });
});

describe('v3 finality from x-status-lifecycle in the runtime spec', () => {
  const lifecycle = loadStatusLifecycle();
  const COMPONENT: Record<string, StatusObject> = {
    TransactionStatus: 'collection', TransferStatus: 'payout', RefundStatus: 'refund', SettlementStatus: 'settlement',
  };

  it('the runtime spec has a lifecycle for transactions, transfers, refunds and settlements', () => {
    // The spec may carry lifecycles for objects no tool returns (ChargebackStatus, from the docs only).
    expect(Object.keys(lifecycle)).toEqual(expect.arrayContaining(Object.keys(COMPONENT)));
  });

  for (const [component, object] of Object.entries(COMPONENT)) {
    it(`${component}: non-final values are pending, final values have a named outcome`, () => {
      for (const [value, entry] of Object.entries(lifecycle[component])) {
        const got = normaliseStatus('v3', object, value).normalised;
        if (entry.final) {
          expect(entry.outcome, `${component} ${value} has no outcome`).toBeDefined();
          expect(['successful', 'failed', 'reversed']).toContain(got);
        } else {
          expect(got).toBe('pending');
        }
      }
    });
  }

  it('a final value with no outcome stays unknown', () => {
    const maps = v3MapsFrom({ TransferStatus: { REJECTED: { stage: 'final', final: true } } });
    expect(maps.payout.REJECTED).toBeUndefined();
  });

  it('outcomes come from the spec: SUCCESSFUL can still be REVERSED, which is not measured yet', () => {
    expect(lifecycle.TransferStatus.SUCCESSFUL).toEqual({ stage: 'final', final: true, outcome: 'paid', after: ['REVERSED'] });
    expect(lifecycle.TransferStatus.REVERSED).toEqual({ stage: 'final', final: true, outcome: 'reversed', measured: false });
    expect(normaliseStatus('v3', 'payout', 'REVERSED').normalised).toBe('reversed');
    expect(normaliseStatus('v3', 'collection', 'voided').normalised).toBe('failed');
  });

  it('settlements come from the spec too: pending (docs only) then completed', () => {
    expect(lifecycle.SettlementStatus.pending).toEqual({ stage: 'initiated', final: false, measured: false });
    expect(normaliseStatus('v3', 'settlement', 'pending').normalised).toBe('pending');
    expect(normaliseStatus('v3', 'settlement', 'completed').normalised).toBe('successful');
    expect(normaliseStatus('v3', 'settlement', 'flagged').normalised).toBe('unknown');
  });

  it('drops an unreadable outcome and keeps the value unknown', () => {
    const lc = parseStatusLifecycle({ 'x-status-lifecycle': { TransferStatus: { SUCCESSFUL: { stage: 'final', final: true, outcome: 'yes' } } } });
    expect(lc.TransferStatus.SUCCESSFUL).toEqual({ stage: 'final', final: true });
    expect(v3MapsFrom(lc).payout.SUCCESSFUL).toBeUndefined();
  });

  it('a value marked final at an earlier stage, or with an unreadable stage, is not final', () => {
    const lc = parseStatusLifecycle({
      'x-status-lifecycle': { TransactionStatus: { successful: { stage: 'in-progress', final: true }, odd: { stage: 'later', final: true } } },
    });
    expect(lc.TransactionStatus).toEqual({ successful: { stage: 'in-progress', final: false } });
    expect(v3MapsFrom(lc).collection.successful).toBe('pending');
  });

  it('refuses a runtime build without x-status-lifecycle', () => {
    expect(() => parseStatusLifecycle({})).toThrow(/x-status-lifecycle/);
  });
});
