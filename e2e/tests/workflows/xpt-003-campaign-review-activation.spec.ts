import { test, expect } from "../../fixtures/base.fixture";
import {
  apiContextFor,
  getOwnBrandProfile,
  brandCreateDraftCampaign,
  brandAddDeliverable,
  brandSubmitCampaignForReview,
  adminReviewCampaign,
  adminChangeCampaignStatus,
  apiPost,
  apiGet,
  e2eTag,
} from "../../helpers/api";

test.describe.serial("XPT-003: Brand campaign draft -> Admin review -> activation (E2E Task 3)", () => {
  const title = e2eTag("XPT003 Campaign");
  let campaignId: string;

  test("Brand A creates a campaign draft and sees it under its own account", async () => {
    const brandA = await apiContextFor("brandA");
    const campaign = await brandCreateDraftCampaign(brandA, title);
    campaignId = campaign.id;
    expect(campaign.reviewStatus).toBe("DRAFT");
    expect(campaign.status).toBe("DRAFT");

    const { body } = await apiGet<{ campaign: { id: string; title: string } }>(
      brandA,
      `/api/brands/campaigns/${campaignId}`,
    );
    expect(body?.campaign.title).toBe(title);
    await brandA.dispose();
  });

  test("Brand A adds a deliverable while still editable (DRAFT)", async () => {
    const brandA = await apiContextFor("brandA");
    const deliverable = await brandAddDeliverable(brandA, campaignId, "Post a review thread");
    expect(deliverable.id).toBeTruthy();
    await brandA.dispose();
  });

  test("Brand A submits the campaign for review; Admin sees it pending", async () => {
    const brandA = await apiContextFor("brandA");
    const submit = await brandSubmitCampaignForReview(brandA, campaignId);
    expect(submit.status).toBe(200);
    expect(submit.body?.campaign.reviewStatus).toBe("PENDING_REVIEW");
    await brandA.dispose();

    const admin = await apiContextFor("admin");
    const { body } = await apiGet<{ campaign: { reviewStatus: string } }>(admin, `/api/admin/campaigns/${campaignId}`);
    expect(body?.campaign.reviewStatus).toBe("PENDING_REVIEW");
    await admin.dispose();
  });

  test("Admin approves the review — this does NOT itself change CampaignStatus", async () => {
    const admin = await apiContextFor("admin");
    const review = await adminReviewCampaign(admin, campaignId, "APPROVE");
    expect(review.status).toBe(200);
    expect(review.body?.campaign.reviewStatus).toBe("APPROVED");

    const { body } = await apiGet<{ campaign: { status: string; reviewStatus: string } }>(
      admin,
      `/api/admin/campaigns/${campaignId}`,
    );
    expect(body?.campaign.status).toBe("DRAFT"); // unchanged — activation is a separate step
    expect(body?.campaign.reviewStatus).toBe("APPROVED");
    await admin.dispose();
  });

  test("Admin activates the campaign as a separate, explicit action", async () => {
    const admin = await apiContextFor("admin");
    const activate = await adminChangeCampaignStatus(admin, campaignId, "ACTIVE");
    expect(activate.status).toBe(200);
    expect(activate.body?.campaign.status).toBe("ACTIVE");
    await admin.dispose();
  });

  test("the now-active, approved campaign is joinable by a Creator", async () => {
    const creatorA = await apiContextFor("creatorA");
    const { body } = await apiGet<{ campaign: { id: string; status: string } }>(
      creatorA,
      `/api/creators/campaigns/${campaignId}`,
    );
    expect(body?.campaign.status).toBe("ACTIVE");
    await creatorA.dispose();
  });
});

test.describe.serial("XPT-003 regression (E2E Task 4, Defect A — FIXED): campaign activation now enforces review approval", () => {
  // Previously (E2E Task 3) this block documented a confirmed gap: a
  // brand-authored campaign could be activated via /:id/status without its
  // review ever being approved. E2E Task 4 fixed this in
  // backend/src/modules/campaigns/campaigns.service.ts's
  // changeCampaignStatus() — this block now asserts the corrected,
  // real-backend behavior through the actual authenticated Admin API.
  const title = e2eTag("XPT003-gap Campaign");
  let campaignId: string;

  test("Brand A creates a draft and never submits it for review", async () => {
    const brandA = await apiContextFor("brandA");
    const campaign = await brandCreateDraftCampaign(brandA, title);
    campaignId = campaign.id;
    expect(campaign.reviewStatus).toBe("DRAFT");
    await brandA.dispose();
  });

  test("FIXED: Admin cannot activate it via /:id/status while review is still DRAFT (never submitted)", async () => {
    const admin = await apiContextFor("admin");
    const activate = await adminChangeCampaignStatus(admin, campaignId, "ACTIVE");
    expect(activate.status).toBe(409);

    const { body } = await apiGet<{ campaign: { reviewStatus: string; status: string } }>(
      admin,
      `/api/admin/campaigns/${campaignId}`,
    );
    expect(body?.campaign.reviewStatus).toBe("DRAFT");
    expect(body?.campaign.status).toBe("DRAFT"); // unchanged by the rejected activation
    await admin.dispose();
  });
});

test.describe.serial("XPT-003 Defect A: rejected-review Brand campaign cannot be activated (E2E Task 4)", () => {
  const title = e2eTag("XPT003-rejected Campaign");
  let campaignId: string;

  test.beforeAll(async () => {
    const brandA = await apiContextFor("brandA");
    const campaign = await brandCreateDraftCampaign(brandA, title);
    campaignId = campaign.id;
    await brandAddDeliverable(brandA, campaignId, "Post a review thread");
    await brandSubmitCampaignForReview(brandA, campaignId);
    await brandA.dispose();

    const admin = await apiContextFor("admin");
    const review = await adminReviewCampaign(admin, campaignId, "REJECT");
    expect(review.status).toBe(200);
    expect(review.body?.campaign.reviewStatus).toBe("REJECTED");
    await admin.dispose();
  });

  test("Admin cannot activate a campaign whose review was REJECTED", async () => {
    const admin = await apiContextFor("admin");
    const activate = await adminChangeCampaignStatus(admin, campaignId, "ACTIVE");
    expect(activate.status).toBe(409);
    await admin.dispose();
  });
});

test.describe("XPT-003 Defect A: Admin-created campaigns (reviewStatus: null) retain unrestricted activation (E2E Task 4)", () => {
  test("Admin can activate its own DRAFT, non-brand-review campaign via /:id/status exactly as before the fix", async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    await brandA.dispose();

    // Created explicitly as DRAFT (not the usual one-step ACTIVE shortcut)
    // specifically so this test exercises the real /:id/status activation
    // endpoint — the one Defect A's fix touches — for a reviewStatus: null
    // (admin-created) campaign.
    const create = await apiPost<{ campaign: { id: string; reviewStatus: string | null } }>(
      admin,
      "/api/admin/campaigns",
      {
        brandId: brand.id,
        title: e2eTag("Defect-A admin-created campaign"),
        description: e2eTag("Admin-authored, not part of brand review"),
        objective: "Drive E2E awareness",
        status: "DRAFT",
      },
    );
    expect(create.status).toBe(201);
    expect(create.body?.campaign.reviewStatus).toBeNull();

    const activate = await adminChangeCampaignStatus(admin, create.body!.campaign.id, "ACTIVE");
    expect(activate.status).toBe(200);
    expect(activate.body?.campaign.status).toBe("ACTIVE");
    await admin.dispose();
  });
});
