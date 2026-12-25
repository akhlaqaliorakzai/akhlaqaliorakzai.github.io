import rateLimit from "express-rate-limit";
import { isTest } from "../config/env.js";

/**
 * Applied to login/register specifically — not a global limiter.
 *
 * The higher test-mode limit isn't a weaker security posture — it's purely
 * because every request in the test suite comes from the same loopback
 * "IP" as far as express-rate-limit can tell, so a real-world limit would
 * get exhausted by the test suite itself after a handful of test cases,
 * not by anything resembling an actual brute-force attempt.
 */
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 1000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again later." },
});

/**
 * Factory rather than a bare instance, specifically so a test can build its
 * own isolated copy at the real production `limit` (5) without being
 * affected by the `isTest` bump below — see
 * tests/campaign-inquiries-rate-limit.test.ts, which mounts this on a tiny
 * standalone Express app (no database, no session) to verify the actual
 * threshold deterministically, without waiting 15 minutes or risking
 * cross-test interference with the shared `app` instance every other test
 * file imports.
 */
export function createCampaignInquiryRateLimit(limit: number) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many submissions. Please try again later." },
  });
}

/**
 * Applied to the public campaign-inquiry submission endpoint only.
 * `isTest` bumps this the same way `authRateLimit` does above, so the main
 * functional test suite (many distinct submission scenarios in one file)
 * never trips it — the real 5-per-15-minutes threshold is instead verified
 * directly via `createCampaignInquiryRateLimit(5)` in its own isolated test.
 */
export const campaignInquiryRateLimit = createCampaignInquiryRateLimit(isTest ? 1000 : 5);
