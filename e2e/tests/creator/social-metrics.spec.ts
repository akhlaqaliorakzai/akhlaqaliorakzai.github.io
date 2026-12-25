import { test, expect } from "../../fixtures/auth.fixture";
import { apiContextFor, apiGet } from "../../helpers/api";

/**
 * Creator social metrics and analytics (E2E Task 5). Confirmed directly
 * against source before writing these tests:
 * - Only YouTube has a real, free, officially-supported sync API
 *   (backend/src/modules/social/youtube.service.ts); every other platform
 *   is self-reported only (src/features/social/components/social-account-card.tsx).
 * - `.env.e2e` deliberately has no YOUTUBE_API_KEY (architecture audit §11),
 *   so `GET /api/auth/providers`'s `youtube.enabled` is false in this
 *   environment — the YouTube card must therefore show the same
 *   self-reported "Submit statistics" flow as every other platform, not a
 *   "Sync from YouTube" button. This test suite never calls the real
 *   sync endpoint or any real Google/YouTube service.
 */
test.describe("Self-reported social metrics, end to end (E2E Task 5)", () => {
  test("Creator adds an Instagram profile URL, submits self-reported stats, and sees them pending review", async ({
    creatorAPage,
  }) => {
    await creatorAPage.goto("/app/creator/profile");

    const instagramCard = creatorAPage.getByTestId("social-account-card-INSTAGRAM");
    const urlInput = instagramCard.locator("input").first();
    await urlInput.fill(`https://instagram.com/e2e-creator-a-${Date.now()}`);
    await instagramCard.getByRole("button", { name: "Save" }).click();
    await expect(instagramCard.getByText("(self-reported)")).toBeVisible();

    await instagramCard.getByRole("button", { name: "Submit statistics" }).click();
    const dialog = creatorAPage.getByRole("dialog");
    await expect(dialog.getByText("Submit your statistics")).toBeVisible();
    await dialog.getByLabel("Followers").fill("1200");
    await dialog.getByLabel("Following").fill("300");
    await dialog.getByLabel("Posts").fill("42");
    await dialog.getByRole("button", { name: "Submit for review" }).click();

    await expect(creatorAPage.getByText("Pending review").first()).toBeVisible();
  });

  test("Admin reviews the self-reported submission; Creator then sees it as admin-reviewed, still clearly self-reported in origin", async ({
    adminPage,
    creatorAPage,
  }) => {
    // Submit a fresh one via the real creator UI so this test is
    // independent of the previous test's ordering.
    await creatorAPage.goto("/app/creator/profile");
    const instagramCard = creatorAPage.getByTestId("social-account-card-INSTAGRAM");
    await instagramCard.locator("input").first().fill(`https://instagram.com/e2e-creator-a-${Date.now()}`);
    await instagramCard.getByRole("button", { name: "Save" }).click();
    await instagramCard.getByRole("button", { name: "Submit statistics" }).click();
    const dialog = creatorAPage.getByRole("dialog");
    await dialog.getByLabel("Followers").fill("5000");
    await dialog.getByRole("button", { name: "Submit for review" }).click();
    // .first(): the card prepends new submissions (social-account-card.tsx's
    // onSubmitted: (s) => [s, ...prev]), and Creator A's identity is shared
    // and reused across the whole E2E suite, so older pending submissions
    // from earlier runs/tests can still be present here.
    await expect(instagramCard.getByText("Pending review").first()).toBeVisible();

    await adminPage.goto("/app/admin/social-metrics");
    // .first(): the admin queue is ordered createdAt desc (social.service.ts),
    // so the newest (the one just submitted above) is always first — same
    // reasoning as above, multiple pending Instagram rows for Creator A can
    // coexist here.
    const row = adminPage.getByTestId("social-metric-submission-row").filter({ hasText: "E2E Creator A · Instagram" }).first();
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Approve" }).click();

    await creatorAPage.reload();
    await expect(instagramCard.getByText("Admin-reviewed").first()).toBeVisible();
  });
});

test.describe("YouTube sync is honestly unavailable without a configured key — falls back to self-reported (E2E Task 5)", () => {
  test("the YouTube card shows 'Submit statistics', not 'Sync from YouTube', confirming no real external call path is offered", async ({
    creatorAPage,
  }) => {
    const { body } = await apiGet<{ youtube: { enabled: boolean } }>(
      await apiContextFor("creatorA"),
      "/api/auth/providers",
    );
    expect(body?.youtube.enabled).toBe(false); // confirms the E2E environment has no YOUTUBE_API_KEY, as intended

    await creatorAPage.goto("/app/creator/profile");
    const youtubeCard = creatorAPage.getByTestId("social-account-card-YOUTUBE");
    // The statistics section (Sync/Submit button included) only renders
    // once a profile URL exists for this platform (social-account-card.tsx:
    // the whole block is gated on `{account && (...)}`) — add one first,
    // same as every other platform needs before it shows any stats UI.
    await youtubeCard.locator("input").first().fill(`https://youtube.com/@e2e-creator-a-${Date.now()}`);
    await youtubeCard.getByRole("button", { name: "Save" }).click();
    await expect(youtubeCard.getByRole("button", { name: "Sync from YouTube" })).not.toBeVisible();
    await expect(youtubeCard.getByRole("button", { name: "Submit statistics" })).toBeVisible();
  });
});

test.describe("Ownership and authorization (E2E Task 5)", () => {
  test("a Creator session cannot reach the admin-only social-metrics review route at all", async () => {
    const creatorB = await apiContextFor("creatorB");
    // There is no "/social-accounts/:platform/metrics" route reachable
    // across creators at all (every creators.routes.ts route is scoped to
    // req.user.id, with no :id param to substitute) — the one other
    // surface to confirm is that the admin-only review route rejects a
    // CREATOR session outright, before any ownership question even arises.
    const res = await creatorB.get("/api/admin/social-metrics");
    expect(res.status()).toBe(403);
    await creatorB.dispose();
  });
});
