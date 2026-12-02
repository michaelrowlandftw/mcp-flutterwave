import { z } from 'zod';
import { server } from '../server.js';
import { buildRequest, loadSpec, operation, type McpClass, type Operation } from '../spec/runtimeSpec.js';
import { v3RateLimiter } from '../client/middleware/authMiddlewareV3.js';
import { setUsageHeaders } from '../config/userAgent.js';
import { railsFor, statusNote, type StatusNote } from '../verify/statusPage.js';

/**
 * Spec-driven v3 tools (parity with Paystack's MCP server, 2026-12-01): any operation in the candidate
 * spec is reachable without a hand-written tool. One calling tool per operation class, so read-only
 * mode, tool allowlists, confirmation, amount caps and live approvals all apply by tool name, as for
 * every other tool (src/config/toolSafety.ts). A tool refuses an operation of another class.
 */
export const GENERIC_TOOLS: Record<McpClass, string> = {
  read: 'read_flutterwave_api',
  write: 'write_flutterwave_api',
  money: 'move_money_flutterwave_api',
  identity: 'send_identity_flutterwave_api',
};

export const OPERATIONS_URI = 'flutterwave://v3/operations';

type Out = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };
const text = (value: unknown, isError = false): Out => ({
  content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
  ...(isError ? { isError: true } : {}),
});

/**
 * The customer's next step after a charge (3DS, a captcha, an app hand-off such as Wave): V3 puts it in one of
 * three fields depending on the rail, so the result names it whichever was used.
 */
export function redirectUrlOf(response: any): string {
  const candidates = [
    response?.meta?.authorization?.redirect,
    response?.data?.meta?.authorization?.redirect,
    response?.meta?.authorization?.redirect_url,
    response?.data?.meta?.authorization?.redirect_url,
  ];
  return candidates.find((value) => typeof value === 'string' && value !== '') ?? '';
}

function summaryOf(op: Operation) {
  return {
    operation_id: op.operationId,
    method: op.method,
    path: op.path,
    summary: op.summary,
    tags: op.tags,
    class: op.class,
    call_with: GENERIC_TOOLS[op.class],
    ...(op.confirmation?.role ? { payment_confirmation: op.confirmation } : {}),
  };
}

/** Send one checked request. Writes are never retried: an unknown outcome is reported as unknown. */
type CallArgs = { operation_id: string; path_params?: Record<string, unknown>; query?: Record<string, unknown>; body?: unknown };

/** On an unexpected failure: is there an announced incident for this currency and rail? (src/verify/statusPage.ts) */
async function withStatus(out: Out, op: Operation, args: CallArgs, fetchImpl: typeof fetch): Promise<Out> {
  const body = (args.body && typeof args.body === 'object' ? args.body : {}) as Record<string, unknown>;
  const currency = [body.currency, body.debit_currency, args.query?.currency].find((v) => typeof v === 'string') as string | undefined;
  const chargeType = typeof args.query?.type === 'string' ? (args.query.type as string) : undefined;
  let note: StatusNote | undefined;
  try {
    note = await statusNote(currency?.toUpperCase(), railsFor(op.path, chargeType), fetchImpl);
  } catch {
    note = undefined;
  }
  if (note) out.content.push({ type: 'text', text: JSON.stringify({ flutterwave_status_page: note }, null, 2) });
  return out;
}

const UNEXPECTED = /maintenance|service unavailable|an error occurred|temporarily unavailable/i;

export async function callOperation(
  cls: McpClass,
  args: CallArgs,
  fetchImpl: typeof fetch = fetch,
): Promise<Out> {
  let op: Operation;
  let req: { method: string; url: string; body?: unknown };
  try {
    op = operation(args.operation_id);
    if (op.class !== cls) {
      return text(`${op.operationId} is a ${op.class} operation: call it with ${GENERIC_TOOLS[op.class]}. Nothing was sent.`, true);
    }
    req = buildRequest(op, args);
  } catch (error) {
    return text(`${error instanceof Error ? error.message : String(error)} Nothing was sent.`, true);
  }
  await v3RateLimiter.throttle();
  const headers = setUsageHeaders(new Headers({ Authorization: `Bearer ${process.env.FLW_SECRET_KEY ?? ''}` }));
  if (req.body !== undefined) headers.set('Content-Type', 'application/json');
  let res: Response;
  try {
    res = await fetchImpl(req.url, {
      method: req.method,
      headers,
      body: req.body !== undefined ? JSON.stringify(req.body) : undefined,
      signal: AbortSignal.timeout(Number(process.env.FLW_TIMEOUT_MS) || 60_000),
    });
  } catch (error) {
    return withStatus(unknownOutcome(op, `no answer (${error instanceof Error ? error.name : 'error'})`), op, args, fetchImpl);
  }
  const raw = await res.text();
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    // A gateway page instead of JSON (for example Cloudflare's 502): the outcome is unknown.
    if (res.status >= 500 || op.class !== 'read') return withStatus(unknownOutcome(op, `HTTP ${res.status}, body not JSON`), op, args, fetchImpl);
    return text({ http: res.status, operation_id: op.operationId, body: raw.slice(0, 500) }, true);
  }
  if (res.status >= 500 && op.class !== 'read') return withStatus(unknownOutcome(op, `HTTP ${res.status}`, body), op, args, fetchImpl);
  const redirect = res.status < 400 ? redirectUrlOf(body) : '';
  const out = text(
    { http: res.status, operation_id: op.operationId, ...(redirect ? { customer_redirect_url: redirect } : {}), body },
    res.status >= 400,
  );
  const message = String((body as { message?: unknown } | null)?.message ?? '');
  if (res.status >= 500 || (res.status >= 400 && UNEXPECTED.test(message))) return withStatus(out, op, args, fetchImpl);
  return out;
}

function unknownOutcome(op: Operation, why: string, body?: unknown): Out {
  return text(
    {
      status: 'unknown',
      operation_id: op.operationId,
      reason: why,
      next_step:
        op.class === 'read'
          ? 'Try the read again later.'
          : 'Flutterwave may have acted on this request. Do not send it again: look the object up by your reference (a list or get operation) first, and send it again only if nothing exists.',
      ...(body !== undefined ? { body } : {}),
    },
    true,
  );
}

const callShape = {
  operation_id: z.string().describe('operationId from list_flutterwave_operations or get_flutterwave_operation.'),
  path_params: z.record(z.string(), z.union([z.string(), z.number()])).optional().describe('Values for {placeholders} in the path.'),
  query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().describe('Query parameters named in the operation.'),
};

export function registerGenericTools(): void {
  const { version } = loadSpec();
  const all = () => [...loadSpec().ops.values()];

  server.tool(
    'list_flutterwave_operations',
    `List the Flutterwave V3 operations this server can call (candidate spec ${version ?? ''}), with the tool to call each one with. Filter by tag or class.`,
    {
      tag: z.string().optional().describe('For example Transfers, Transactions, Refunds.'),
      class: z.enum(['read', 'write', 'money', 'identity']).optional(),
    },
    async ({ tag, class: cls }) =>
      text(
        all()
          .filter((op) => (!tag || op.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) && (!cls || op.class === cls))
          .map(summaryOf),
      ),
  );

  server.tool(
    'get_flutterwave_operation',
    'The parameters and request body schema of one Flutterwave V3 operation, from the candidate spec.',
    { operation_id: z.string() },
    async ({ operation_id }) => {
      try {
        const op = operation(operation_id);
        return text({ ...summaryOf(op), parameters: op.parameters, request_body: op.body ?? null, body_required: op.bodyRequired });
      } catch (error) {
        return text(error instanceof Error ? error.message : String(error), true);
      }
    },
  );

  server.tool(
    GENERIC_TOOLS.read,
    'Call a read (GET) operation of the Flutterwave V3 API by operation_id. To confirm a payment, verify by id (verifyTransaction) and never decide from verify-by-reference.',
    callShape,
    async (args) => callOperation('read', args),
  );

  const withBody = { ...callShape, body: z.unknown().optional().describe('Request body, as the operation schema describes it.') };
  server.tool(GENERIC_TOOLS.write, 'Call a write operation of the Flutterwave V3 API that moves no money (create, update, cancel, delete) by operation_id.', withBody, async (args) => callOperation('write', args));
  server.tool(GENERIC_TOOLS.money, 'Call an operation of the Flutterwave V3 API that moves money (charges, transfers, refunds, bills, chargebacks) by operation_id. Raw card data is refused: use hosted checkout or a tokenised charge.', withBody, async (args) => callOperation('money', args));
  server.tool(GENERIC_TOOLS.identity, 'Call an operation of the Flutterwave V3 API that sends identity data (BVN consent, account resolution, OTPs) by operation_id.', withBody, async (args) => callOperation('identity', args));

  server.resource(
    'flutterwave_v3_operations',
    OPERATIONS_URI,
    { description: 'Every Flutterwave V3 operation this server can call, with its class and tool.', mimeType: 'application/json' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(all().map(summaryOf), null, 1) }] }),
  );
}
