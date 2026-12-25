import { afterAll, afterEach, beforeAll } from "vitest";
import { prisma } from "../src/db/prisma.js";
import { env, isTest } from "../src/config/env.js";

// Hard guard: this file truncates tables in `beforeEach`/`afterEach`. Refuse
// to even load if the environment doesn't look like the test config, so a
// misconfigured run can never wipe the dev database by accident.
if (!isTest) {
  throw new Error(
    "Refusing to run the test suite: NODE_ENV is not 'test'. " +
      "Run tests via `npm test` (which loads .env.test), never against .env.",
  );
}
if (!env.DATABASE_URL.includes("test")) {
  throw new Error(
    `Refusing to run the test suite: DATABASE_URL does not look like a test database (${env.DATABASE_URL}).`,
  );
}

async function resetDatabase() {
  await prisma.$transaction([
    // No FK to User (connect-pg-simple drives this table itself, keyed only
    // by an opaque `sid` — see middleware/session.ts) — cleared here purely
    // so session rows don't pile up unbounded across a whole test run.
    prisma.session.deleteMany(),
    // Phase 8 — Brand Billing & Payments: must come before brandProfile/user
    // deleteMany below (Invoice.brandId/createdByUserId etc. are RESTRICT,
    // not CASCADE — see the migration's own FK choices).
    prisma.incomingPayment.deleteMany(),
    prisma.paymentSubmission.deleteMany(),
    prisma.invoiceLineItem.deleteMany(),
    prisma.invoice.deleteMany(),
    prisma.uploadedFile.deleteMany(),
    prisma.bankInstructions.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.brandInvitation.deleteMany(),
    prisma.campaignInquiry.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.wallet.deleteMany(),
    prisma.creatorReferral.deleteMany(),
    prisma.creatorScore.deleteMany(),
    prisma.socialMetricSubmission.deleteMany(),
    prisma.externalAuthAccount.deleteMany(),
    prisma.submissionReview.deleteMany(),
    prisma.submissionVersion.deleteMany(),
    prisma.submission.deleteMany(),
    prisma.campaignParticipant.deleteMany(),
    prisma.campaignApplication.deleteMany(),
    prisma.campaignDeliverable.deleteMany(),
    prisma.campaign.deleteMany(),
    prisma.creatorSocialAccount.deleteMany(),
    prisma.creatorProfile.deleteMany(),
    prisma.brandProfile.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

beforeAll(async () => {
  await resetDatabase();
});

afterEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});
