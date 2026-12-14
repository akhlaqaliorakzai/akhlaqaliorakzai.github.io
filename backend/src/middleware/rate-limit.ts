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
