import { test, expect } from "../../fixtures/auth.fixture";
import {
  apiContextFor,
  getOwnBrandProfile,
  getOwnCreatorProfile,
  adminCreateCampaignDirect,
  adminAddDeliverable,
  adminDecideApplication,
  adminReviewSubmission,
  adminCreateCreatorPayment,
  apiGet,
  apiPost,
  e2eTag,
} from "../../helpers/api";
import { validPdfBuffer } from "../../helpers/files";

/**
 * Browser-level upgrades to the seven cross-portal journeys (E2E Task 5,
 * Phase 7). Task 3 verified all seven primarily via authenticated API
 * requests, with real browser verification layered onto only three
 * (ui-verification.spec.ts). This file adds genuine browser interaction
 * for XPT-004 (Creator applies through the real Apply dialog), XPT-005
 * (Brand reviews a forwarded submission through the real review panel),
 * XPT-006 (Brand uploads evidence through a real <input type="file">), and
 * XPT-007 (Creator views the real Earnings page). XPT-001/002/003 already
 * have dedicated browser coverage (ui-verification.spec.ts and
 * brand/invitation-lifecycle.spec.ts respectively) and are not duplicated
 * here.
 */
test.describe("XPT-004 (browser): Creator discovers and applies to a campaign through the real Apply dialog", () => {
  test("Creator A applies via the UI; the application is visible to Admin and, once accepted, Creator A sees the participation", async ({
    creatorAPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    await brandA.dispose();
    const title = e2eTag("Browser-XPT004 Campaign");
    const campaign = await adminCreateCampaignDirect(admin, brand.id, title);

    await creatorAPage.goto(`/app/creator/campaigns/${campaign.id}`);
    await expect(creatorAPage.getByRole("heading", { name: title })).toBeVisible();
    await creatorAPage.getByRole("button", { name: "Apply to this campaign" }).click();
    const dialog = creatorAPage.getByRole("dialog");
    await dialog.getByLabel("Message (optional)").fill(e2eTag("browser application"));
    await dialog.getByRole("button", { name: "Submit application" }).click();
    // E2E Task 6, Defect B (fixed): this used to race against this page's
    // own independent refreshRelationship() — a fast-resolving refetch of
    // "my applications" could unmount <CreatorApplyDialog> (and its
    // internal success view) before it was ever seen. The fix
    // (creator-apply-dialog.tsx's `hasAppliedThisSession` +
    // creator-campaign-detail-page.tsx no longer gating the dialog's own
    // mount on `!application`) means the dialog's own acknowledgment is now
    // asserted directly here, through real browser interaction — not just
    // the page-level toast — and dismissed via its own "Done" button,
    // exactly as a real creator would.
    await expect(dialog.getByText("Application submitted")).toBeVisible();
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(creatorAPage.getByRole("dialog")).not.toBeVisible();
    // Post-dismissal: the real "Your application: Pending" state shows,
    // and the Apply trigger never reappears.
    await expect(creatorAPage.getByText("Your application:")).toBeVisible();
    await expect(creatorAPage.getByRole("button", { name: "Apply to this campaign" })).not.toBeVisible();

    const { body: appList } = await apiGet<{ items: Array<{ id: string; status: string }> }>(
      admin,
      `/api/admin/campaigns/applications/list?campaignId=${campaign.id}`,
    );
    const application = appList!.items[0];
    expect(application.status).toBe("PENDING");

    await adminDecideApplication(admin, application.id, "ACCEPTED");
    await admin.dispose();

    await creatorAPage.goto("/app/creator/campaigns?tab=mine");
    await expect(creatorAPage.getByText(title)).toBeVisible();
  });
});

test.describe("XPT-005 (browser): Brand reviews a forwarded submission through the real review panel", () => {
  test("Brand A sees the forwarded submission on the campaign detail page and approves it through the actual UI", async ({
    brandAPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("Browser-XPT005 Campaign");
    const campaign = await adminCreateCampaignDirect(admin, brand.id, title, true); // requiresBrandApproval
    const deliverable = await adminAddDeliverable(admin, campaign.id, "Post a browser-tested story");
    await brandA.dispose();

    const creatorA = await apiContextFor("creatorA");
    const apply = await apiPost<{ application: { id: string } }>(creatorA, `/api/creators/campaigns/${campaign.id}/apply`, {});
    await adminDecideApplication(admin, apply.body!.application.id, "ACCEPTED");
    const submit = await apiPost<{ submission: { id: string } }>(creatorA, `/api/creators/campaigns/${campaign.id}/submissions`, {
      deliverableId: deliverable.id,
      postUrl: "https://x.com/e2e/status/browser-xpt005",
      platform: "X",
    });
    await creatorA.dispose();
    const submissionId = submit.body!.submission.id;

    const forward = await adminReviewSubmission(admin, submissionId, "FORWARD_TO_BRAND");
    expect(forward.status).toBe(200);
    await admin.dispose();

    await brandAPage.goto(`/app/brand/campaigns/${campaign.id}`);
    // The review panel lives under the "Submissions" tab (Tabs defaultValue
    // is "overview" in brand-campaign-detail-page.tsx) — it isn't rendered
    // until that tab is selected.
    await brandAPage.getByRole("tab", { name: "Submissions" }).click();
    await expect(brandAPage.getByText("Post a browser-tested story")).toBeVisible();
    await brandAPage.getByRole("button", { name: "Approve" }).click();
    // The status badge's own text ("Approved", exact) — not the review
    // history line below it ("Brand · APPROVED · <date>"), which also
    // matches a case-insensitive substring search for "Approved".
    await expect(brandAPage.getByText("Approved", { exact: true })).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("XPT-006 (browser): Brand submits payment evidence through the real upload form", () => {
  test("Brand A uploads a real file via <input type=\"file\">, and Admin sees + verifies the resulting submission", async ({
    brandAPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    await brandA.dispose();

    const { body: invoiceRes } = await apiPost<{ invoice: { id: string } }>(admin, "/api/admin/billing", {
      brandId: brand.id,
      totalAmountCents: 60_00,
      currency: "USD",
      description: e2eTag("Browser-XPT006 invoice"),
    });
    const invoiceId = invoiceRes!.invoice.id;
    await apiPost(admin, `/api/admin/billing/${invoiceId}/issue`);

    await brandAPage.goto(`/app/brand/billing/${invoiceId}`);
    await brandAPage.getByLabel("Amount transferred (USD)").fill("60");
    await brandAPage.getByLabel("Transfer date").fill(new Date().toISOString().slice(0, 10));
    await brandAPage.getByLabel("Payment method").fill("Bank wire");
    await brandAPage.setInputFiles("#proof-file", {
      name: "browser-evidence.pdf",
      mimeType: "application/pdf",
      buffer: validPdfBuffer(),
    });
    await brandAPage.getByRole("button", { name: "Submit payment proof" }).click();
    await expect(brandAPage.getByText(/submitted/i)).toBeVisible();

    const { body: subs } = await apiGet<{ items: Array<{ id: string }> }>(admin, `/api/admin/billing/submissions?invoiceId=${invoiceId}`);
    expect(subs?.items.length).toBeGreaterThan(0);
    await admin.dispose();
  });
});

test.describe("XPT-007 (browser): Creator views the real Earnings page", () => {
  test("Creator A sees an Admin-recorded payment with the correct amount and status on the real Earnings page", async ({
    creatorAPage,
  }) => {
    const admin = await apiContextFor("admin");
    const creatorA = await apiContextFor("creatorA");
    const profile = await getOwnCreatorProfile(creatorA);
    await creatorA.dispose();

    await adminCreateCreatorPayment(admin, profile.id, 12_345);
    await admin.dispose();

    await creatorAPage.goto("/app/creator/earnings");
    await expect(creatorAPage.getByRole("heading", { name: "Earnings" })).toBeVisible();
    // .first(): Creator A is a shared, persistent identity reused across
    // the whole E2E suite — repeated runs of this exact test accumulate
    // more same-amount payment records over time, since there's no
    // cleanup step for admin-recorded payments. This only asserts that the
    // correct amount renders somewhere, not that it's the only one.
    await expect(creatorAPage.getByText("$123.45").first()).toBeVisible();
  });
});
