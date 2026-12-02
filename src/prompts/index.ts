import { server } from '../server.js';

/**
 * One v3 prompt: how to work with the spec-driven tools. The per-area prompts named tools that were never
 * registered (list_transactions, get_transaction_totals) and were removed with the hand-written v3 tools.
 */
export const OPERATIONS_PROMPT = `You are connected to the Flutterwave V3 API through tools generated from a candidate OpenAPI spec
built from measured Test Mode and production answers.

1. Find the operation: list_flutterwave_operations (filter by tag, such as Transfers or Transactions, or by class),
   then get_flutterwave_operation for its parameters and request body.
2. Call it with the tool the listing names: read_flutterwave_api (GET), write_flutterwave_api (creates and updates
   that move no money), move_money_flutterwave_api (charges, transfers, refunds, bills), send_identity_flutterwave_api
   (account resolution, OTPs). Writes ask the person to confirm first; money is capped when caps are set.
3. To confirm a payment, use the webhook, then verify by id (verify_payment, or verifyTransaction). Never decide that an
   order is paid or unpaid from verify-by-reference: it returns one transaction by an undocumented rule. To find every
   transaction under a tx_ref, list with getMultipleTransactions and tx_ref, from and to.
4. If a write answers with status "unknown", Flutterwave may have acted: look the object up by your reference before
   sending anything again.
5. BVN: use initiate_bvn_verification and get_bvn_details (match / no-match only); the generic tools refuse BVN
   operations. Card numbers are never accepted: take card payments on hosted checkout or as a tokenised charge.`;

export function registerPrompts() {
  server.prompt(
    'flutterwave_v3_operations',
    'How to find and call any Flutterwave V3 operation safely with this server.',
    async () => ({ messages: [{ role: 'user', content: { type: 'text', text: OPERATIONS_PROMPT } }] }),
  );
}
