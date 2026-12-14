import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertSafePathParam } from '../utils/safePath.js';

/**
 * The runtime build of the candidate Flutterwave V3 spec (`spec/flutterwave-v3.runtime.json`).
 *
 * It is generated from measured Test Mode and production answers, outside this repo, and copied here
 * unchanged: request structure only, with each operation's class for the tool policy (`x-mcp-class`:
 * read, write, money, identity). Raw card operations and fields are not in it, so a raw card charge
 * cannot be described to the model. The generic tools (src/tools/generic.ts) reach every operation
 * through it, so a new operation needs a new spec, not a new hand-written tool.
 */

export type McpClass = 'read' | 'write' | 'money' | 'identity';

export type Schema = {
  type?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  enum?: unknown[];
  items?: Schema;
  oneOf?: Schema[];
  anyOf?: Schema[];
  allOf?: Schema[];
  format?: string;
  'x-transfer-kind'?: string;
  'x-charge-type'?: string;
};

export type Param = { name: string; in: 'path' | 'query' | 'header' | 'cookie'; required?: boolean; schema?: Schema };

export type Operation = {
  operationId: string;
  method: string;
  path: string;
  summary?: string;
  tags: string[];
  class: McpClass;
  parameters: Param[];
  body?: Schema;
  bodyRequired: boolean;
  confirmation?: { role?: string; use_instead?: string[] };
};

type RawOp = {
  operationId?: string;
  summary?: string;
  tags?: string[];
  'x-mcp-class'?: McpClass;
  parameters?: Param[];
  requestBody?: { required?: boolean; content?: { 'application/json'?: { schema?: Schema } } };
  'x-payment-confirmation'?: { role?: string; use_instead?: string[] };
};

/** What a final status means for the money. */
export type Outcome = 'paid' | 'not-paid' | 'reversed';
/**
 * One status value's place in its object's lifecycle (`x-status-lifecycle` in the runtime build). A final value
 * carries its outcome and may list `after`, the final statuses it can still move to (SUCCESSFUL to REVERSED).
 * `measured: false` marks a value listed from the guide and never seen in V3.
 */
export type LifecycleEntry = {
  stage: 'initiated' | 'in-progress' | 'final';
  final: boolean;
  outcome?: Outcome;
  after?: string[];
  measured?: boolean;
};
/** Status component (TransactionStatus, TransferStatus, RefundStatus) to its values. */
export type StatusLifecycle = Record<string, Record<string, LifecycleEntry>>;

type RawSpec = {
  info?: { version?: string };
  servers?: { url: string }[];
  paths: Record<string, Record<string, RawOp>>;
  'x-status-lifecycle'?: StatusLifecycle;
  'x-networks'?: unknown;
};

/**
 * The mobile money network names per country (`x-networks` in the runtime build, from 2026-12-14), derived from
 * measurements like the status lifecycles. V3 itself does not check the name: it accepts an unknown one and starts
 * a payment with it, so this server checks it. `state` is `paid` once a production payment sent with the name
 * completed, otherwise `candidate`.
 */
export type NetworkName = { name: string; state: 'paid' | 'candidate' };
export type CountryNetworks = {
  currency?: string;
  chargeType?: string;
  networkSent: boolean;
  operators: { operator: string; names: NetworkName[] }[];
};
export type Networks = Record<string, CountryNetworks>;

const SPEC_FILE = fileURLToPath(new URL('../../spec/flutterwave-v3.runtime.json', import.meta.url));
export const API_BASE = 'https://api.flutterwave.com';
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
/** Never sent through the model, whatever the spec says (Security, DX-RFC-001). */
const RAW_CARD = /^(card_number|cvv|pin|encrypted_pin|client)$/i;

let cached: { version?: string; ops: Map<string, Operation> } | undefined;

export function parseSpec(raw: RawSpec): { version?: string; ops: Map<string, Operation> } {
  const ops = new Map<string, Operation>();
  for (const [path, byMethod] of Object.entries(raw.paths ?? {})) {
    for (const method of METHODS) {
      const op = byMethod[method];
      if (!op?.operationId || !op['x-mcp-class']) continue; // unclassified operations are not offered
      ops.set(op.operationId, {
        operationId: op.operationId,
        method: method.toUpperCase(),
        path,
        summary: op.summary,
        tags: op.tags ?? [],
        class: op['x-mcp-class'],
        parameters: op.parameters ?? [],
        body: op.requestBody?.content?.['application/json']?.schema,
        bodyRequired: !!op.requestBody?.required,
        confirmation: op['x-payment-confirmation'],
      });
    }
  }
  return { version: raw.info?.version, ops };
}

export function loadSpec(): { version?: string; ops: Map<string, Operation> } {
  if (!cached) {
    cached = parseSpec(JSON.parse(readFileSync(SPEC_FILE, 'utf8')) as RawSpec);
    for (const id of Object.keys(HANDLED_ELSEWHERE)) cached.ops.delete(id);
  }
  return cached;
}

/**
 * The stage, finality and outcome of every status value the candidate spec lists (from `+20261213`). Each value
 * is initiated, in progress or final; a value not listed is never final; a final value without a readable outcome
 * is kept without one, and the status maps treat it as unknown. Throws if the build has none, so an
 * older runtime build fails at start rather than treating every status as unknown.
 */
export function parseStatusLifecycle(raw: { 'x-status-lifecycle'?: unknown }): StatusLifecycle {
  const lc = raw['x-status-lifecycle'];
  if (!lc || typeof lc !== 'object') {
    throw new Error('The runtime spec has no x-status-lifecycle: replace spec/flutterwave-v3.runtime.json with a build from +20261213 or later.');
  }
  const out: StatusLifecycle = {};
  for (const [component, values] of Object.entries(lc as Record<string, unknown>)) {
    out[component] = {};
    for (const [value, entry] of Object.entries((values ?? {}) as Record<string, Partial<LifecycleEntry>>)) {
      const stage = entry?.stage;
      if (stage !== 'initiated' && stage !== 'in-progress' && stage !== 'final') continue; // unreadable: left unlisted, so never final
      const final = entry.final === true && stage === 'final';
      const e: LifecycleEntry = { stage, final };
      if (final && (entry.outcome === 'paid' || entry.outcome === 'not-paid' || entry.outcome === 'reversed')) e.outcome = entry.outcome;
      if (final && Array.isArray(entry.after)) e.after = entry.after.filter((a): a is string => typeof a === 'string');
      if (entry.measured === false) e.measured = false;
      out[component][value] = e;
    }
  }
  return out;
}

let lifecycleCache: StatusLifecycle | undefined;

export function loadStatusLifecycle(): StatusLifecycle {
  lifecycleCache ??= parseStatusLifecycle(JSON.parse(readFileSync(SPEC_FILE, 'utf8')) as RawSpec);
  return lifecycleCache;
}

/** Reads `x-networks`; an unreadable entry is left out, and a build without it gives {} (no check). */
export function parseNetworks(raw: { 'x-networks'?: unknown }): Networks {
  const out: Networks = {};
  const nets = raw['x-networks'];
  if (!nets || typeof nets !== 'object') return out;
  for (const [country, e] of Object.entries(nets as Record<string, any>)) {
    if (!e || typeof e !== 'object' || !Array.isArray(e.operators)) continue;
    out[country] = {
      currency: typeof e.currency === 'string' ? e.currency : undefined,
      chargeType: typeof e.charge_type === 'string' ? e.charge_type : undefined,
      networkSent: e.network_sent !== false,
      operators: e.operators
        .filter((g: any) => g && typeof g.operator === 'string' && Array.isArray(g.names))
        .map((g: any) => ({
          operator: g.operator,
          names: g.names
            .filter((n: any) => n && typeof n.name === 'string')
            .map((n: any) => ({ name: n.name, state: n.state === 'paid' ? 'paid' : 'candidate' })),
        })),
    };
  }
  return out;
}

let networksCache: Networks | undefined;

export function loadNetworks(): Networks {
  networksCache ??= parseNetworks(JSON.parse(readFileSync(SPEC_FILE, 'utf8')) as RawSpec);
  return networksCache;
}

/**
 * Why a mobile money charge's `network` is refused, or undefined. The countries are those whose charge type is the
 * request's `type`, narrowed by `country`, then by `currency`. A name no source gives for them is refused; so is a
 * candidate name once its operator has a name a production payment completed with (send that one instead).
 */
export function networkProblem(networks: Networks, type: unknown, body: unknown): string | undefined {
  if (typeof type !== 'string' || !body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  let countries = Object.entries(networks).filter(([, e]) => e.chargeType === type && e.networkSent);
  if (!countries.length) return undefined;
  const country = typeof b.country === 'string' ? b.country.toUpperCase() : '';
  const currency = typeof b.currency === 'string' ? b.currency.toUpperCase() : '';
  if (country) countries = countries.filter(([c]) => c === country);
  else if (currency) countries = countries.filter(([, e]) => (e.currency ?? '').toUpperCase() === currency);
  if (!countries.length) return undefined; // a country or currency the spec has no network list for
  const where = countries.map(([c]) => c).join(', ');
  const listing = countries
    .map(([c, e]) => `${c}: ${e.operators.map((g) => `${g.operator} (${g.names.map((n) => n.name + (n.state === 'paid' ? ', paid' : '')).join(', ')})`).join('; ')}`)
    .join('. ');
  const sent = b.network;
  if (sent === undefined || sent === null || sent === '') {
    return `Mobile money needs "network". Names for ${where}: ${listing}.`;
  }
  const name = String(sent).toUpperCase();
  for (const [, e] of countries) {
    for (const g of e.operators) {
      const hit = g.names.find((n) => n.name.toUpperCase() === name);
      if (!hit) continue;
      const paid = g.names.filter((n) => n.state === 'paid').map((n) => n.name);
      if (hit.state !== 'paid' && paid.length) {
        return `Network "${String(sent)}" has not completed a payment for ${g.operator}, and ${paid.join(', ')} has: send that name.`;
      }
      return undefined;
    }
  }
  return `Network "${String(sent)}" is not a known name for ${where}. Flutterwave accepts any name and starts a payment with it, so it is refused here. Names: ${listing}.`;
}

/**
 * Operations the spec-driven tools do not offer, with the tool to use instead. BVN results carry identity data
 * that Security's review of DX-RFC-001 allows only as match / no-match (src/tools/verification.ts).
 */
export const HANDLED_ELSEWHERE: Record<string, string> = {
  initiateBVNConsent: 'initiate_bvn_verification',
  verifyBVNConsent: 'get_bvn_details',
};

export function operation(id: string): Operation {
  if (HANDLED_ELSEWHERE[id]) {
    throw new Error(`${id} is not offered here: use ${HANDLED_ELSEWHERE[id]}, which returns match / no-match only.`);
  }
  const op = loadSpec().ops.get(id);
  if (!op) {
    throw new Error(`Unknown operation_id "${id}". Use list_flutterwave_operations to find one.`);
  }
  return op;
}

export type RequestArgs = {
  path_params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: unknown;
};

function hasRawCard(value: unknown, depth = 0): string | undefined {
  if (!value || typeof value !== 'object' || depth > 8) return undefined;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (RAW_CARD.test(k)) return k;
    const inner = hasRawCard(v, depth + 1);
    if (inner) return inner;
  }
  return undefined;
}

function checkEnum(where: string, schema: Schema | undefined, value: unknown): void {
  if (schema?.enum && value !== undefined && !schema.enum.includes(value)) {
    throw new Error(`${where} must be one of ${schema.enum.map((v) => JSON.stringify(v)).join(', ')}.`);
  }
}

/** Missing required body fields, at the top level, for a plain schema. */
function missingPlain(schema: Schema, body: unknown): string[] {
  if (!Array.isArray(schema.required)) return [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) return schema.required;
  return schema.required.filter((f) => (body as Record<string, unknown>)[f] === undefined);
}

/** A union branch's name for an error: the spec's kind markers, else its position. */
function branchName(branch: Schema, i: number): string {
  return branch['x-transfer-kind'] ?? branch['x-charge-type'] ?? `branch ${i + 1}`;
}

/**
 * Why the body fails the schema's required fields, or undefined when it passes.
 * A union (anyOf, oneOf) passes when one branch has all its required fields; a branch that
 * states none accepts any body, as before. Otherwise every branch is named with what it lacks,
 * so the caller can pick the kind they meant (the transfer body: local or international).
 */
function missingFields(schema: Schema | undefined, body: unknown): string | undefined {
  if (!schema) return undefined;
  const union = schema.anyOf ?? schema.oneOf;
  if (!union) {
    const missing = missingPlain(schema, body);
    return missing.length ? `Missing required body fields: ${missing.join(', ')}.` : undefined;
  }
  const lacks = union.map((b) => missingPlain(b, body));
  if (lacks.some((m) => m.length === 0)) return undefined;
  const parts = union.map((b, i) => `${branchName(b, i)} needs ${lacks[i].join(', ')}`);
  return `Missing required body fields for every kind of body: ${parts.join('; ')}.`;
}

/**
 * Build the request for an operation from the caller's arguments, checked against the spec:
 * path parameters present and safe, no unknown or missing query parameters, enums respected,
 * required body fields present, and no raw card data anywhere.
 */
export function buildRequest(op: Operation, args: RequestArgs): { method: string; url: string; body?: unknown } {
  const card = hasRawCard(args.body) ?? hasRawCard(args.query);
  if (card) throw new Error(`"${card}" is raw card data: it must not pass through the AI model. Use hosted checkout or a tokenised charge.`);

  let path = op.path;
  for (const p of op.parameters.filter((x) => x.in === 'path')) {
    const value = args.path_params?.[p.name];
    if (value === undefined || value === '') throw new Error(`Path parameter "${p.name}" is required.`);
    assertSafePathParam(value);
    checkEnum(`Path parameter "${p.name}"`, p.schema, value);
    path = path.replace(`{${p.name}}`, encodeURIComponent(String(value)));
  }
  const extraPath = Object.keys(args.path_params ?? {}).filter(
    (k) => !op.parameters.some((p) => p.in === 'path' && p.name === k),
  );
  if (extraPath.length) throw new Error(`Unknown path parameters: ${extraPath.join(', ')}.`);

  const queryParams = op.parameters.filter((p) => p.in === 'query');
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(args.query ?? {})) {
    const p = queryParams.find((q) => q.name === k);
    if (!p) {
      throw new Error(
        `Unknown query parameter "${k}" for ${op.operationId}. Known: ${queryParams.map((q) => q.name).join(', ') || 'none'}.`,
      );
    }
    checkEnum(`Query parameter "${k}"`, p.schema, v);
    if (v !== undefined && v !== null) query.set(k, String(v));
  }
  for (const p of queryParams) {
    if (p.required && !query.has(p.name)) throw new Error(`Query parameter "${p.name}" is required.`);
  }

  if (args.body !== undefined && !op.body) throw new Error(`${op.operationId} takes no request body.`);
  if (op.bodyRequired && args.body === undefined) throw new Error(`${op.operationId} needs a request body.`);
  const missing = args.body !== undefined ? missingFields(op.body, args.body) : undefined;
  if (missing) throw new Error(missing);
  if (op.method === 'POST' && op.path === '/v3/charges') {
    const bad = networkProblem(loadNetworks(), args.query?.type, args.body);
    if (bad) throw new Error(bad);
  }

  const qs = query.toString();
  return { method: op.method, url: `${API_BASE}${path}${qs ? `?${qs}` : ''}`, ...(args.body !== undefined ? { body: args.body } : {}) };
}
