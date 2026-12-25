import { test, expect } from "../../fixtures/auth.fixture";
import {
  apiContextFor,
  getOwnBrandProfile,
  brandCreateDraftCampaign,
  adminCreateCampaignDirect,
  creatorApply,
  adminDecideApplication,
  submitPublicInquiry,
  anonymousApiContext,
  e2eTag,
} from "../../helpers/api";

/**
 * Real browser verification layered on top of API-created state (E2E Task 3).
 * The workflow specs under e2e/tests/workflows/ prove the backend state
 * machine end to end at the API level; this file proves the *UI* actually
 * surfaces the resulting state to a real user — an API 200 is not, on its
 * own, evidence that a human would ever see the change (per this task's
 * explicit instruction not to treat one as proof of the other).
 */
test.describe("UI visibility of backend-driven state changes (E2E Task 3)", () => {
  test("Brand A sees its own API-created campaign draft rendered in the real Brand Portal UI", async ({ brandAPage }) => {
    const brandA = await apiContextFor("brandA");
    const title = e2eTag("UI-visible Brand Campaign");
    await brandCreateDraftCampaign(brandA, title);
    await brandA.dispose();

    await brandAPage.goto("/app/brand/campaigns");
    await expect(brandAPage.getByText(title)).toBeVisible();
  });

  test("Creator A sees an Admin-accepted application reflected as a real participation in the Creator Portal UI", async ({
    creatorAPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("UI-visible Participation Campaign");
    const campaign = await adminCreateCampaignDirect(admin, brand.id, title);
    await brandA.dispose();

    const creatorA = await apiContextFor("creatorA");
    const apply = await creatorApply(creatorA, campaign.id);
    await creatorA.dispose();

    await adminDecideApplication(admin, apply.body!.application.id, "ACCEPTED");
    await admin.dispose();

    await creatorAPage.goto("/app/creator/campaigns?tab=mine");
    await expect(creatorAPage.getByText(title)).toBeVisible();
  });

  test("Admin sees a real, API-submitted public inquiry rendered in the Admin Portal UI via search", async ({
    adminPage,
  }) => {
    const anon = await anonymousApiContext();
    const companyName = e2eTag("UI-visible Inquiry Co");
    const { status } = await submitPublicInquiry(anon, { companyName });
    expect(status).toBe(201);
    await anon.dispose();

    await adminPage.goto("/app/admin/inquiries");
    await adminPage.getByPlaceholder("Search name, email, or company...").fill(companyName);
    await expect(adminPage.getByText(companyName)).toBeVisible();
  });
});
