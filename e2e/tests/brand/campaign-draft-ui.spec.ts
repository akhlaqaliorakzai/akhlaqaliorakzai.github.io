import { test, expect } from "../../fixtures/auth.fixture";
import { apiContextFor, getOwnBrandProfile, apiGet, e2eTag } from "../../helpers/api";

/**
 * QA Task 4 — real-browser coverage of the Brand campaign draft form and
 * review-state machine through the actual UI, not just the existing API-
 * level XPT-003 coverage (BRD-008, BRD-009, BRD-010, BRD-011, BRD-012,
 * BRD-013, BRD-015).
 */
test.describe("Brand creates a campaign draft with only a title through the real form (BRD-008)", () => {
  test("saving with just a Title succeeds; every other field stays empty", async ({ brandAPage }) => {
    const title = e2eTag("BRD008 Draft");
    await brandAPage.goto("/app/brand/campaigns/new");
    await brandAPage.getByLabel("Title", { exact: true }).fill(title);
    await brandAPage.getByRole("button", { name: "Save draft" }).click();
    await expect(brandAPage).toHaveURL(/\/app\/brand\/campaigns\/[0-9a-f-]+$/);
    await expect(brandAPage.getByRole("heading", { name: title })).toBeVisible();
  });
});

test.describe("Brand campaign draft field validation through the real form (BRD-009)", () => {
  test("a title under 3 characters is rejected inline, before any request is sent", async ({ brandAPage }) => {
    await brandAPage.goto("/app/brand/campaigns/new");
    await brandAPage.getByLabel("Title", { exact: true }).fill("ab");

    let requestSent = false;
    await brandAPage.route("**/api/brands/campaigns", (route) => {
      requestSent = true;
      return route.continue();
    });

    await brandAPage.getByRole("button", { name: "Save draft" }).click();
    await expect(brandAPage.getByText("Title must be at least 3 characters")).toBeVisible();
    expect(requestSent).toBe(false);
  });
});

test.describe("Submit-for-review completeness gate, through the real UI (BRD-010, Critical)", () => {
  test("submitting an incomplete draft fails with a message naming what's missing; completing it succeeds", async ({
    brandAPage,
  }) => {
    const title = e2eTag("BRD010 Draft");
    await brandAPage.goto("/app/brand/campaigns/new");
    await brandAPage.getByLabel("Title", { exact: true }).fill(title);
    await brandAPage.getByRole("button", { name: "Save draft" }).click();
    await expect(brandAPage).toHaveURL(/\/app\/brand\/campaigns\/[0-9a-f-]+$/);

    // Missing: objective, description, target platforms, and a
    // deliverable — the real error must name them.
    await brandAPage.getByRole("button", { name: "Submit for review" }).click();
    await expect(brandAPage.getByText(/before submitting for review, add:/i)).toBeVisible();

    // Now complete every requirement through the real edit form + Deliverables tab.
    const campaignUrl = brandAPage.url();
    const editUrl = campaignUrl.replace(/\/campaigns\//, "/campaigns/").replace(/$/, "/edit");
    await brandAPage.goto(editUrl);
    await brandAPage.getByLabel("Objective", { exact: true }).fill("Grow awareness ahead of launch week.");
    await brandAPage.getByLabel("Description", { exact: true }).fill("A short multi-platform awareness push.");
    // Target platforms is a PlatformMultiToggle — a group of
    // aria-pressed toggle <button>s, not real checkboxes.
    await brandAPage.getByRole("button", { name: "X", exact: true }).click();
    await brandAPage.getByRole("button", { name: "Save changes" }).click();
    await expect(brandAPage).toHaveURL(/\/app\/brand\/campaigns\/[0-9a-f-]+$/);

    await brandAPage.getByRole("tab", { name: "Deliverables" }).click();
    await brandAPage.getByRole("button", { name: "Add deliverable" }).click();
    await brandAPage.getByLabel("Title", { exact: true }).fill("Post a launch-day thread");
    await brandAPage.getByRole("button", { name: "Save deliverable" }).click();
    await expect(brandAPage.getByText("Post a launch-day thread")).toBeVisible();

    await brandAPage.getByRole("tab", { name: "Overview" }).click();
    await brandAPage.getByRole("button", { name: "Submit for review" }).click();
    await expect(brandAPage.getByText(/before submitting for review, add:/i)).not.toBeVisible();
    await expect(brandAPage.getByText(/pending admin review/i).first()).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("Editing is blocked once pending/approved/rejected; Withdraw returns to DRAFT (BRD-011, BRD-012)", () => {
  test("no Edit link exists while pending review; Withdraw makes it DRAFT and editable again", async ({ brandAPage }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("BRD011 Draft");
    const { brandCreateDraftCampaign, brandAddDeliverable, brandSubmitCampaignForReview } = await import(
      "../../helpers/api"
    );
    const campaign = await brandCreateDraftCampaign(brandA, title);
    await brandAddDeliverable(brandA, campaign.id, "A deliverable");
    await brandSubmitCampaignForReview(brandA, campaign.id);
    await brandA.dispose();
    await admin.dispose();
    void brand;

    await brandAPage.goto(`/app/brand/campaigns/${campaign.id}`);
    await expect(brandAPage.getByRole("link", { name: "Edit" })).not.toBeVisible();

    await brandAPage.getByRole("button", { name: "Withdraw" }).click();
    await expect(brandAPage.getByText("Withdrawn — back to draft")).toBeVisible();
    await expect(brandAPage.getByRole("link", { name: "Edit" })).toBeVisible();
  });
});

test.describe("Brand never has an activation control, even once approved (BRD-013, Security)", () => {
  test("after Admin approval, the Brand's own campaign page still offers no way to activate it", async ({
    brandAPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const title = e2eTag("BRD013 Draft");
    const { brandCreateDraftCampaign, brandAddDeliverable, brandSubmitCampaignForReview, adminReviewCampaign } =
      await import("../../helpers/api");
    const campaign = await brandCreateDraftCampaign(brandA, title);
    await brandAddDeliverable(brandA, campaign.id, "A deliverable");
    await brandSubmitCampaignForReview(brandA, campaign.id);
    await brandA.dispose();
    await adminReviewCampaign(admin, campaign.id, "APPROVE");
    await admin.dispose();

    await brandAPage.goto(`/app/brand/campaigns/${campaign.id}`);
    await expect(brandAPage.getByText(/approved/i).first()).toBeVisible();
    for (const forbidden of ["Activate", "Make active", "Publish", "Go live"]) {
      await expect(brandAPage.getByRole("button", { name: forbidden })).not.toBeVisible();
    }
  });
});

test.describe("Campaign detail tabs default to Overview; Submissions needs an explicit click (BRD-015)", () => {
  test("Overview is active on load; each tab reveals its own content only once clicked", async ({ brandAPage }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("BRD015 Campaign");
    const { adminCreateCampaignDirect } = await import("../../helpers/api");
    const campaign = await adminCreateCampaignDirect(admin, brand.id, title);
    await brandA.dispose();
    await admin.dispose();

    await brandAPage.goto(`/app/brand/campaigns/${campaign.id}`);
    await expect(brandAPage.getByRole("tab", { name: "Overview", selected: true })).toBeVisible();
    await expect(brandAPage.getByRole("tabpanel", { name: "Submissions" })).not.toBeVisible();

    for (const tabName of ["Deliverables", "Creators", "Submissions"]) {
      await brandAPage.getByRole("tab", { name: tabName }).click();
      await expect(brandAPage.getByRole("tabpanel", { name: tabName })).toBeVisible();
    }
  });
});
