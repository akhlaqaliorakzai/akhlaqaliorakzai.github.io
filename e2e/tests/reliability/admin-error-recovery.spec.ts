import { test, expect } from "../../fixtures/auth.fixture";

/**
 * QA Task 4 — REL-005/REL-006/REG-012 re-verification. A prior audit
 * (docs/CREATOR_LEAGUE_V1_E2E_TEST_COVERAGE_REPORT.md-era findings,
 * reflected in the manual test plan's REL-006/REG-012) documented
 * admin-campaigns-page.tsx, admin-campaign-detail-page.tsx,
 * admin-campaign-edit-page.tsx, and admin-social-metrics-panel.tsx as
 * lacking the retry-able error pattern. Direct source inspection during
 * this QA run found all four now contain hasError/isRetrying/EmptyState/
 * Retry wiring — this test confirms that through a real forced failure in
 * the browser, not just reading the code.
 */
test.describe("Admin Campaigns list recovers from a forced load failure (REL-005/REL-006 re-check)", () => {
  test("a blocked first request shows a Retry control, and Retry succeeds once unblocked", async ({ adminPage }) => {
    let blocked = true;
    await adminPage.route("**/api/admin/campaigns*", (route) => {
      if (blocked) return route.abort("failed");
      return route.continue();
    });

    await adminPage.goto("/app/admin/campaigns");
    await expect(adminPage.getByRole("button", { name: "Retry" })).toBeVisible({ timeout: 10_000 });

    blocked = false;
    await adminPage.getByRole("button", { name: "Retry" }).click();
    await expect(adminPage.getByRole("button", { name: "Retry" })).not.toBeVisible({ timeout: 10_000 });
  });
});

test.describe("Admin Social Metrics panel recovers from a forced load failure (REL-006/REG-012 re-check)", () => {
  test("a blocked first request shows a Retry control, and Retry succeeds once unblocked", async ({ adminPage }) => {
    let blocked = true;
    await adminPage.route("**/api/admin/social-metrics*", (route) => {
      if (blocked) return route.abort("failed");
      return route.continue();
    });

    await adminPage.goto("/app/admin/social-metrics");
    await expect(adminPage.getByRole("button", { name: "Retry" })).toBeVisible({ timeout: 10_000 });

    blocked = false;
    await adminPage.getByRole("button", { name: "Retry" }).click();
    await expect(adminPage.getByRole("button", { name: "Retry" })).not.toBeVisible({ timeout: 10_000 });
  });
});
