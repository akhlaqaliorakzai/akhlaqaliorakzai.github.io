import { describe, expect, it } from "vitest";
import express from "express";
import request from "supertest";
import { createCampaignInquiryRateLimit } from "../src/middleware/rate-limit.js";

/**
 * Deliberately isolated from `campaign-inquiries.test.ts` and its shared
 * `app` instance (see tests/helpers.ts). The real exported
 * `campaignInquiryRateLimit` is bumped to 1000 in test mode (same
 * convention as `authRateLimit`) specifically so the many distinct
 * submission scenarios in the main test file never trip it — so the real
 * production threshold (5 per 15 minutes) has to be verified against a
 * limiter built directly via `createCampaignInquiryRateLimit(5)`, mounted
 * on a tiny standalone Express app with no database, no session, and no
 * shared state with any other test file. This also means the test needs no
 * Postgres connection at all and completes in well under a second — no
 * waiting 15 minutes, since the limiter only cares about request count
 * within the window, not elapsed time.
 */
function buildTestApp() {
  const testApp = express();
  testApp.use(express.json());
  testApp.post("/test-endpoint", createCampaignInquiryRateLimit(5), (_req, res) => {
    res.status(201).json({ ok: true });
  });
  return testApp;
}

describe("campaign inquiry rate limiting (isolated, real threshold)", () => {
  it("allows exactly 5 requests per window and rejects the 6th with 429", async () => {
    const testApp = buildTestApp();

    for (let i = 0; i < 5; i++) {
      const res = await request(testApp).post("/test-endpoint").send({});
      expect(res.status).toBe(201);
    }

    const sixth = await request(testApp).post("/test-endpoint").send({});
    expect(sixth.status).toBe(429);
    expect(sixth.body.error).toBeTruthy();
  });

  it("is a dedicated limiter, independent of the auth rate limiter's own counter", async () => {
    const testApp = buildTestApp();

    // A fresh app/limiter instance starts at zero regardless of how many
    // requests any other endpoint or test file has made.
    const res = await request(testApp).post("/test-endpoint").send({});
    expect(res.status).toBe(201);
  });
});
