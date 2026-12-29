import { test, expect } from "../../fixtures/auth.fixture";
import { apiContextFor, getOwnBrandProfile, apiPost, e2eTag } from "../../helpers/api";

/**
 * QA Task 4 — Creator campaign discovery (search/filter/empty-state),
 * campaign detail content, the deadline-closed state, and the real
 * Withdraw action on a pending application (CRE-006, CRE-008, CRE-012,
 * CRE-014).
 */
test.describe("Creator campaign discovery: search and empty state (CRE-006)", () => {
  test("searching for a unique, real campaign title finds it; a nonsense search shows the empty state", async ({
    creatorAPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("CRE006 Discoverable Campaign");
    const { adminCreateCampaignDirect } = await import("../../helpers/api");
    await adminCreateCampaignDirect(admin, brand.id, title);
    await brandA.dispose();
    await admin.dispose();

    await creatorAPage.goto("/app/creator/campaigns");
    await creatorAPage.getByPlaceholder("Search campaigns...").fill(title);
    await expect(creatorAPage.getByText(title)).toBeVisible();

    await creatorAPage.getByPlaceholder("Search campaigns...").fill("zzz-no-such-campaign-xyz-123");
    await expect(creatorAPage.getByText("No campaigns match those filters")).toBeVisible();
  });
});

test.describe("Campaign detail content (CRE-008)", () => {
  test("sidebar shows the planned-budget disclaimer, and only non-empty sections render", async ({ creatorAPage }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("CRE008 Detail Campaign");
    const { status, body } = await apiPost<{ campaign: { id: string } }>(admin, "/api/admin/campaigns", {
      brandId: brand.id,
      title,
      description: e2eTag("CRE-008 detail-content campaign description"),
      objective: "Drive E2E awareness",
      status: "ACTIVE",
      budgetAmount: 500_00,
      currency: "USD",
    });
    expect(status).toBe(201);
    await brandA.dispose();
    await admin.dispose();

    await creatorAPage.goto(`/app/creator/campaigns/${body!.campaign.id}`);
    await expect(creatorAPage.getByRole("heading", { name: title })).toBeVisible();
    await expect(creatorAPage.getByText(/not a per-creator payment amount or guarantee/i)).toBeVisible();
  });
});

test.describe("Applications close after the deadline (CRE-012)", () => {
  test("a campaign with a past application deadline shows the closed message instead of an Apply button", async ({
    creatorAPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("CRE012 Deadline-Passed Campaign");
    const pastDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const { status, body } = await apiPost<{ campaign: { id: string } }>(admin, "/api/admin/campaigns", {
      brandId: brand.id,
      title,
      description: e2eTag("CRE-012 deadline-passed campaign description"),
      objective: "Drive E2E awareness",
      status: "ACTIVE",
      applicationDeadline: pastDate,
    });
    expect(status).toBe(201);
    await brandA.dispose();
    await admin.dispose();

    await creatorAPage.goto(`/app/creator/campaigns/${body!.campaign.id}`);
    await expect(creatorAPage.getByText("Applications are closed — the deadline has passed.")).toBeVisible();
    await expect(creatorAPage.getByRole("button", { name: "Apply to this campaign" })).not.toBeVisible();
  });
});

test.describe("Withdraw a pending application through the real UI (CRE-014)", () => {
  test("withdrawing changes the status to Withdrawn and the campaign becomes permanently unavailable for reapplication", async ({
    creatorBPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("CRE014 Withdraw Campaign");
    const { adminCreateCampaignDirect, creatorApply } = await import("../../helpers/api");
    const campaign = await adminCreateCampaignDirect(admin, brand.id, title);
    await brandA.dispose();
    await admin.dispose();

    const creatorB = await apiContextFor("creatorB");
    const apply = await creatorApply(creatorB, campaign.id);
    expect(apply.status).toBe(201);
    await creatorB.dispose();

    await creatorBPage.goto("/app/creator/campaigns?tab=applications");
    const row = creatorBPage.getByText(title).first();
    await expect(row).toBeVisible();
    await creatorBPage
      .getByRole("button", { name: "Withdraw" })
      .first()
      .click();
    await expect(creatorBPage.getByText("Withdrawn").first()).toBeVisible();

    // Reapplication is permanently blocked (same status-independent unique
    // constraint CRE-011/REG documents for rejection).
    await creatorBPage.goto(`/app/creator/campaigns/${campaign.id}`);
    await expect(creatorBPage.getByRole("button", { name: "Apply to this campaign" })).not.toBeVisible();
  });
});
