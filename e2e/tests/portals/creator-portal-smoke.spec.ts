import { test, expect } from "../../fixtures/auth.fixture";
import { E2E_API_URL, E2E_IDENTITIES } from "../../helpers/environment";

test.describe("Creator portal smoke (E2E Task 2, Part I)", () => {
  test("Creator signs in via the real login form and reaches the Creator portal", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_IDENTITIES.creatorA.email);
    await page.getByLabel("Password", { exact: true }).fill(E2E_IDENTITIES.creatorA.password!);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/app\/creator/);
  });

  test("Creator can load the main Creator dashboard", async ({ creatorAPage }) => {
    await creatorAPage.goto("/app/creator");
    await expect(creatorAPage).toHaveURL(/\/app\/creator$/);
    await expect(creatorAPage.getByRole("heading", { name: "Overview" })).toBeVisible();
  });

  test("Creator cannot access Admin-only pages", async ({ creatorAPage }) => {
    await creatorAPage.goto("/app/admin");
    await expect(creatorAPage).toHaveURL(/\/app\/unauthorized$/);
  });

  test("Creator cannot access Brand-only pages", async ({ creatorAPage }) => {
    await creatorAPage.goto("/app/brand");
    await expect(creatorAPage).toHaveURL(/\/app\/unauthorized$/);
  });

  test("backend independently rejects a Creator session calling an Admin-only API, not just the UI guard", async ({
    creatorAPage,
  }) => {
    // Absolute URL — `page.request` otherwise resolves relative paths
    // against the frontend baseURL (Vite, :5174), which has no /api proxy
    // and would serve its SPA shell with a misleading 200.
    const res = await creatorAPage.request.get(`${E2E_API_URL}/api/admin/creators`);
    expect([401, 403]).toContain(res.status());
  });
});
