import { test, expect } from "../../fixtures/base.fixture";
import {
  apiContextFor,
  getOwnBrandProfile,
  adminCreateCampaignDirect,
  adminAddDeliverable,
  creatorApply,
  adminDecideApplication,
  creatorSubmit,
  adminReviewSubmission,
  brandReviewSubmission,
  apiGet,
  e2eTag,
} from "../../helpers/api";

test.describe.serial("XPT-005a: Submission review WITHOUT Brand approval required (E2E Task 3)", () => {
  let campaignId: string;
  let deliverableId: string;
  let submissionId: string;

  test.beforeAll(async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const campaign = await adminCreateCampaignDirect(admin, brand.id, e2eTag("XPT005a Campaign"));
    campaignId = campaign.id;
    const deliverable = await adminAddDeliverable(admin, campaignId, "Post a demo video");
    deliverableId = deliverable.id;
    await admin.dispose();
    await brandA.dispose();

    const creatorA = await apiContextFor("creatorA");
    const apply = await creatorApply(creatorA, campaignId);
    await creatorA.dispose();

    const admin2 = await apiContextFor("admin");
    await adminDecideApplication(admin2, apply.body!.application.id, "ACCEPTED");
    await admin2.dispose();
  });

  test("Creator A submits content against the deliverable", async () => {
    const creatorA = await apiContextFor("creatorA");
    const submit = await creatorSubmit(creatorA, campaignId, deliverableId);
    expect(submit.status).toBe(201);
    expect(submit.body?.submission.status).toBe("SUBMITTED");
    submissionId = submit.body!.submission.id;
    await creatorA.dispose();
  });

  test("Admin sees the submission and approves it directly (no brand involvement)", async () => {
    const admin = await apiContextFor("admin");
    const { body: list } = await apiGet<{ items: Array<{ id: string }> }>(
      admin,
      `/api/admin/campaigns/submissions/list?campaignId=${campaignId}`,
    );
    expect(list?.items.some((s) => s.id === submissionId)).toBe(true);

    const review = await adminReviewSubmission(admin, submissionId, "APPROVE");
    expect(review.status).toBe(200);
    expect(review.body?.submission.status).toBe("APPROVED");
    await admin.dispose();
  });

  test("forwarding to Brand is rejected on this campaign (already-APPROVED submission is terminal either way)", async () => {
    // The submission above is already APPROVED (terminal) — FORWARD_TO_BRAND
    // must fail regardless, since resolveAdminDecision also requires
    // currentStatus === "SUBMITTED". This at least confirms the action is
    // rejected, not silently accepted, on a non-brand-approval campaign.
    const admin = await apiContextFor("admin");
    const review = await adminReviewSubmission(admin, submissionId, "FORWARD_TO_BRAND");
    expect(review.status).toBe(409);
    await admin.dispose();
  });

  test("Creator A sees the approved status", async () => {
    const creatorA = await apiContextFor("creatorA");
    const { body } = await apiGet<{ submission: { status: string } }>(creatorA, `/api/creators/campaigns/submissions/${submissionId}`);
    expect(body?.submission.status).toBe("APPROVED");
    await creatorA.dispose();
  });
});

test.describe.serial("XPT-005b: Submission review WITH Brand approval required, incl. forwarding (E2E Task 3)", () => {
  let campaignId: string;
  let deliverableId: string;
  let submissionId: string;

  test.beforeAll(async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);

    const campaign = await adminCreateCampaignDirect(admin, brand.id, e2eTag("XPT005b Campaign"), true);
    campaignId = campaign.id;

    const deliverable = await adminAddDeliverable(admin, campaignId, "Post a sponsored story");
    deliverableId = deliverable.id;
    await admin.dispose();
    await brandA.dispose();

    const creatorB = await apiContextFor("creatorB");
    const apply = await creatorApply(creatorB, campaignId);
    await creatorB.dispose();

    const admin2 = await apiContextFor("admin");
    await adminDecideApplication(admin2, apply.body!.application.id, "ACCEPTED");
    await admin2.dispose();
  });

  test("Creator B submits; Admin forwards to Brand instead of deciding directly", async () => {
    const creatorB = await apiContextFor("creatorB");
    const submit = await creatorSubmit(creatorB, campaignId, deliverableId);
    expect(submit.status).toBe(201);
    submissionId = submit.body!.submission.id;
    await creatorB.dispose();

    const admin = await apiContextFor("admin");
    const forward = await adminReviewSubmission(admin, submissionId, "FORWARD_TO_BRAND");
    expect(forward.status).toBe(200);
    expect(forward.body?.submission.status).toBe("BRAND_REVIEW");
    await admin.dispose();
  });

  test("Brand A (the owning brand) sees the forwarded submission and approves it", async () => {
    const brandA = await apiContextFor("brandA");
    const { body: list } = await apiGet<{ items: Array<{ id: string }> }>(
      brandA,
      `/api/brands/campaigns/submissions/list?campaignId=${campaignId}`,
    );
    expect(list?.items.some((s) => s.id === submissionId)).toBe(true);

    const review = await brandReviewSubmission(brandA, submissionId, "APPROVE");
    expect(review.status).toBe(200);
    expect(review.body?.submission.status).toBe("APPROVED");
    await brandA.dispose();
  });

  test("Brand B cannot see or review Brand A's forwarded submission", async () => {
    const brandB = await apiContextFor("brandB");
    const { body: list } = await apiGet<{ items: Array<{ id: string }> }>(
      brandB,
      `/api/brands/campaigns/submissions/list?campaignId=${campaignId}`,
    );
    expect(list?.items.some((s) => s.id === submissionId)).toBe(false);

    const review = await brandReviewSubmission(brandB, submissionId, "APPROVE");
    expect([403, 404, 409]).toContain(review.status);
    await brandB.dispose();
  });

  test("Admin and Creator B agree on the final APPROVED status", async () => {
    const admin = await apiContextFor("admin");
    const creatorB = await apiContextFor("creatorB");
    const [adminView, creatorView] = await Promise.all([
      apiGet<{ items: Array<{ id: string; status: string }> }>(
        admin,
        `/api/admin/campaigns/submissions/list?campaignId=${campaignId}`,
      ),
      apiGet<{ submission: { status: string } }>(creatorB, `/api/creators/campaigns/submissions/${submissionId}`),
    ]);
    expect(adminView.body?.items.find((s) => s.id === submissionId)?.status).toBe("APPROVED");
    expect(creatorView.body?.submission.status).toBe("APPROVED");
    await admin.dispose();
    await creatorB.dispose();
  });
});
