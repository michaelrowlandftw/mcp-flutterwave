import { registerVerificationTools } from './verification.js';
import { registerGenericTools } from './generic.js';

/**
 * v3 tools. Every v3 operation in the candidate spec is reached through the spec-driven tools
 * (src/tools/generic.ts). The only hand-written v3 tools left are the two BVN tools, in the restricted form
 * Security's review of DX-RFC-001 required (match / no-match only; a full BVN only after confirmation): the
 * generic tools refuse the BVN operations and point here. verify_payment, verify_payout, verify_webhook and
 * get_sandbox_scenarios are shared with v4 (src/tools/index.ts).
 */
export function registerV3Tools() {
  registerVerificationTools();
  registerGenericTools();
}
