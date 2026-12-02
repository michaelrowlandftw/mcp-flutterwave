import createClient from "openapi-fetch";
import type { paths as verificationPaths } from "../types/v3/verification.js";
import authMiddlewareV3 from "../middleware/authMiddlewareV3.js";
import { config } from "../../config/index.js";
import { USER_AGENT } from "../../config/userAgent.js";

/**
 * The one hand-written v3 client left: the BVN tools (src/tools/verification.ts). Every other v3 call goes through
 * the spec-driven tools (src/tools/generic.ts), which build requests from the runtime spec.
 */
const FLW_API_VERSION = process.env.FLW_VERSION || config.flutterwave.version;
const FLW_API_BASE = `${config.flutterwave.apiUrl}/${FLW_API_VERSION}`;

/** Every v3 call times out, so a hung create becomes "unknown", not a silent wait (review L3). */
const timedFetch = (input: Request) => fetch(input, { signal: AbortSignal.timeout(Number(process.env.FLW_TIMEOUT_MS) || 60_000) });

const verificationClient = createClient<verificationPaths>({
    baseUrl: FLW_API_BASE,
    headers: { "User-Agent": USER_AGENT },
    fetch: timedFetch,
});
verificationClient.use(authMiddlewareV3);

export { verificationClient };
