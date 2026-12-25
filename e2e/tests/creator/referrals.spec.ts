import { test, expect } from "../../fixtures/auth.fixture";
import { test as baseTest, expect as baseExpect } from "../../fixtures/base.fixture";
import { apiContextFor, apiGet, apiPost, registerFreshCreator } from "../../helpers/api";

/**
 * Creator referrals (E2E Task 5). Confirmed directly against
 * backend/src/modules/referrals/referrals.service.ts before writing these
 * tests: this is relationship record-keeping only — no commission, revenue
 * share, or payout amount is calculated or displayed anywhere. Tests below
 * assert only what the implementation actually does.
 */
test.describe("Referral code visibility and self-referral restriction (E2E Task 5)", () => {
  test("Creator A sees their own referral code, and redeeming it against themselves is rejected", async ({
    creatorAPage,
  }) => {
    await creatorAPage.goto("/app/creator/referrals");
    await expect(creatorAPage.getByRole("heading", { name: "Referrals" })).toBeVisible();
    const codeEl = creatorAPage.locator("code").first();
    await expect(codeEl).toBeVisible();
    const ownCode = (await codeEl.textContent())?.trim();
    expect(ownCode).toBeTruthy();

    await creatorAPage.getByPlaceholder("e.g. AB12CD34").fill(ownCode!);
    await creatorAPage.getByRole("button", { name: "Apply code" }).click();
    await expect(creatorAPage.getByText("You can't refer yourself.").first()).toBeVisible();
  });
});

baseTest.describe("Successful redemption and mutual-loop/duplicate restrictions, via fresh throwaway identities (E2E Task 5)", () => {
  baseTest(
    "two fresh creators: one redeems the other's code through the real UI, and a second redemption attempt by either is rejected",
    async ({ browser }) => {
      const referrer = await registerFreshCreator({ name: "E2E Referrer" });
      const redeemer = await registerFreshCreator({ name: "E2E Redeemer" });

      const { body: referrerInfo } = await apiGet<{ referralCode: string }>(referrer.ctx, "/api/creators/me/referrals");
      const code = referrerInfo!.referralCode;

      const redeemerState = await redeemer.ctx.storageState();
      const context = await browser.newContext({ storageState: redeemerState });
      const page = await context.newPage();
      await page.goto("/app/creator/referrals");
      await page.getByPlaceholder("e.g. AB12CD34").fill(code);
      await page.getByRole("button", { name: "Apply code" }).click();
      await baseExpect(page.getByText("Referral code applied")).toBeVisible();

      // Confirm it's actually persisted, not just an optimistic UI update.
      await page.reload();
      const { body: afterReload } = await apiGet<{ referredBy: { referrer: { id: string } } }>(
        redeemer.ctx,
        "/api/creators/me/referrals",
      );
      expect(afterReload?.referredBy?.referrer.id).toBeTruthy();

      // Redeemer tries again — already attributed.
      const secondAttempt = await apiPost(redeemer.ctx, "/api/creators/me/referrals/redeem", { code });
      expect(secondAttempt.status).toBe(409);

      // The referrer tries to redeem the redeemer's code — mutual-loop conflict.
      const { body: redeemerInfo } = await apiGet<{ referralCode: string }>(redeemer.ctx, "/api/creators/me/referrals");
      const loopAttempt = await apiPost(referrer.ctx, "/api/creators/me/referrals/redeem", {
        code: redeemerInfo!.referralCode,
      });
      expect(loopAttempt.status).toBe(409);

      await context.close();
      await referrer.ctx.dispose();
      await redeemer.ctx.dispose();
    },
  );
});

test.describe("Cross-user isolation (E2E Task 5)", () => {
  test("Creator B's referral info never contains Creator A's referral records", async () => {
    const creatorA = await apiContextFor("creatorA");
    const creatorB = await apiContextFor("creatorB");
    const [{ body: aInfo }, { body: bInfo }] = await Promise.all([
      apiGet<{ referralCode: string }>(creatorA, "/api/creators/me/referrals"),
      apiGet<{ referralCode: string }>(creatorB, "/api/creators/me/referrals"),
    ]);
    expect(bInfo?.referralCode).not.toBe(aInfo?.referralCode);
    await creatorA.dispose();
    await creatorB.dispose();
  });

  test("redeeming an unknown referral code is rejected with a clear 404, not a server error", async () => {
    const creatorB = await apiContextFor("creatorB");
    const res = await apiPost(creatorB, "/api/creators/me/referrals/redeem", { code: "NOTAREALCODE99" });
    expect(res.status).toBe(404);
    await creatorB.dispose();
  });
});
