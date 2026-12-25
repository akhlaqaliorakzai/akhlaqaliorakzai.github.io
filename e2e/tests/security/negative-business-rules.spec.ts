import { test, expect } from "../../fixtures/base.fixture";
import {
  apiContextFor,
  anonymousApiContext,
  getOwnBrandProfile,
  adminCreateCampaignDirect,
  adminChangeCampaignStatus,
  adminDecideApplication,
  creatorApply,
  adminAddDeliverable,
  creatorSubmit,
  brandReviewSubmission,
  apiPost,
  e2eTag,
} from "../../helpers/api";

test.describe("Negative cases and business-rule enforcement (E2E Task 3, Phase K)", () => {
  test("CSRF: a state-changing request without the X-CSRF-Token header is rejected", async () => {
    const admin = await apiContextFor("admin");
    // Deliberately bypass the helper's CSRF dance — this is the one place
    // we want the header missing.
    const res = await admin.post("/api/admin/campaigns", {
      data: { brandId: "00000000-0000-0000-0000-000000000000", title: "should never be created" },
    });
    expect(res.status()).toBe(403);
    await admin.dispose();
  });

  test("invalid campaign status transition is rejected (ARCHIVED is terminal)", async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const campaign = await adminCreateCampaignDirect(admin, brand.id, e2eTag("Negative-transition Campaign"));
    await adminChangeCampaignStatus(admin, campaign.id, "ARCHIVED");

    const attempt = await adminChangeCampaignStatus(admin, campaign.id, "ACTIVE");
    expect(attempt.status).toBe(409);
    await admin.dispose();
    await brandA.dispose();
  });

  test("deciding an already-decided application a second time is rejected", async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const campaign = await adminCreateCampaignDirect(admin, brand.id, e2eTag("Negative-decision Campaign"));
    await brandA.dispose();

    const creatorA = await apiContextFor("creatorA");
    const apply = await creatorApply(creatorA, campaign.id);
    await creatorA.dispose();

    const first = await adminDecideApplication(admin, apply.body!.application.id, "ACCEPTED");
    expect(first.status).toBe(200);

    const second = await adminDecideApplication(admin, apply.body!.application.id, "REJECTED");
    expect(second.status).toBe(409);
    await admin.dispose();
  });

  test("duplicate application for the same campaign is rejected regardless of the first application's status", async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const campaign = await adminCreateCampaignDirect(admin, brand.id, e2eTag("Negative-duplicate Campaign"));
    await brandA.dispose();
    await admin.dispose();

    const creatorB = await apiContextFor("creatorB");
    const first = await creatorApply(creatorB, campaign.id);
    expect(first.status).toBe(201);
    const second = await creatorApply(creatorB, campaign.id);
    expect(second.status).toBe(409);
    await creatorB.dispose();
  });

  test("invalid payment amount (zero) is rejected by server-side schema validation", async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    await brandA.dispose();

    const { status } = await apiPost(admin, "/api/admin/billing", {
      brandId: brand.id,
      totalAmountCents: 0, // amountCents schema requires a positive integer
      currency: "USD",
      description: e2eTag("invalid amount"),
    });
    expect(status).toBe(400);
    await admin.dispose();
  });

  test("an unauthenticated caller cannot create a campaign inquiry with an invalid email", async () => {
    const anon = await anonymousApiContext();
    const { status } = await apiPost(anon, "/api/campaign-inquiries", {
      contactName: "E2E Tester",
      email: "not-an-email",
      companyName: "E2E Co",
      objective: "Testing invalid email handling end to end",
      details: "This should fail validation before anything is persisted.",
    });
    expect(status).toBe(400);
    await anon.dispose();
  });

  test("Brand cannot review a submission that was never forwarded to it (still ADMIN-owned, SUBMITTED)", async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const campaign = await adminCreateCampaignDirect(admin, brand.id, e2eTag("Negative-forward Campaign"), true);
    const deliverable = await adminAddDeliverable(admin, campaign.id, "Unforwarded deliverable");

    const creatorA = await apiContextFor("creatorA");
    const apply = await creatorApply(creatorA, campaign.id);
    await adminDecideApplication(admin, apply.body!.application.id, "ACCEPTED");
    const submit = await creatorSubmit(creatorA, campaign.id, deliverable.id);
    await creatorA.dispose();

    // Still SUBMITTED (admin never forwarded it) — Brand review must fail.
    const review = await brandReviewSubmission(brandA, submit.body!.submission.id, "APPROVE");
    expect(review.status).toBe(409);
    await admin.dispose();
    await brandA.dispose();
  });
});
