import { describe, expect, it } from 'vitest';
import { buildRequest, loadNetworks, networkProblem, operation, parseNetworks } from '../spec/runtimeSpec.js';

/**
 * Mobile money network names from the runtime spec's x-networks (2026-12-14), derived like the status lifecycles.
 * V3 accepts any network name, an unknown one included, so the server checks it before sending.
 */
describe('mobile money networks from x-networks', () => {
  const nets = loadNetworks();

  it('the runtime spec lists Ghana by operator and M-Pesa as sending no network', () => {
    const gh = nets.GH;
    expect(gh.chargeType).toBe('mobile_money_ghana');
    const names = gh.operators.flatMap((g) => g.names.map((n) => n.name));
    expect(names).toEqual(expect.arrayContaining(['MTN', 'TELECEL', 'VODAFONE', 'AT', 'AIRTELTIGO']));
    expect(gh.operators.find((g) => g.names.some((n) => n.name === 'AT'))?.names.map((n) => n.name)).toContain('AIRTELTIGO');
    expect(nets.KE.networkSent).toBe(false);
  });

  it('refuses an unknown or missing name and accepts a listed one', () => {
    const op = operation('initiateCharge');
    expect(() => buildRequest(op, { query: { type: 'mobile_money_ghana' }, body: { network: 'NOTANETWORK' } })).toThrow(/not a known name for GH/);
    expect(() => buildRequest(op, { query: { type: 'mobile_money_ghana' }, body: {} })).toThrow(/needs "network"/);
    expect(buildRequest(op, { query: { type: 'mobile_money_ghana' }, body: { network: 'telecel' } }).method).toBe('POST');
    expect(buildRequest(op, { query: { type: 'mpesa' }, body: {} }).method).toBe('POST');
  });

  it('narrows by country, then currency, for a charge type several countries share', () => {
    const op = operation('initiateCharge');
    expect(() => buildRequest(op, { query: { type: 'mobile_money_franco' }, body: { country: 'CI', network: 'FREEMONEY' } })).toThrow(/for CI/);
    expect(buildRequest(op, { query: { type: 'mobile_money_franco' }, body: { country: 'SN', network: 'FREEMONEY' } }).method).toBe('POST');
    expect(buildRequest(op, { query: { type: 'mobile_money_franco' }, body: { currency: 'XOF', network: 'WAVE' } }).method).toBe('POST');
  });

  it('once an operator has a paid name, a candidate name of that operator is refused', () => {
    const n = parseNetworks({
      'x-networks': {
        GH: { currency: 'GHS', charge_type: 'mobile_money_ghana', network_sent: true,
          operators: [{ operator: 'AT', names: [{ name: 'AT', state: 'paid' }, { name: 'AIRTELTIGO', state: 'candidate' }] }] },
      },
    });
    expect(networkProblem(n, 'mobile_money_ghana', { network: 'AIRTELTIGO' })).toMatch(/send that name/);
    expect(networkProblem(n, 'mobile_money_ghana', { network: 'AT' })).toBeUndefined();
    expect(networkProblem(n, 'mobile_money_uganda', { network: 'X' })).toBeUndefined();
    expect(parseNetworks({})).toEqual({});
  });
});
