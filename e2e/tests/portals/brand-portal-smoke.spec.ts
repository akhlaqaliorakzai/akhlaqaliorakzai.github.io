import { test, expect } from "../../fixtures/auth.fixture";
import { E2E_API_URL, E2E_IDENTITIES } from "../../helpers/environment";

test.describe("Brand portal smoke (E2E Task 2, Part I)", () => {
  test("Brand signs in via the real login form and reaches the Brand portal", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_IDENTITIES.brandA.email);
    await page.getByLabel("Password", { exact: true }).fill(E2E_IDENTITIES.brandA.password!);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/app\/brand/);
  });

  test("Brand can load the main Brand dashboard", async ({ brandAPage }) => {
    await brandAPage.goto("/app/brand");
    await expect(brandAPage).toHaveURL(/\/app\/brand$/);
    await expect(brandAPage.getByRole("heading", { name: "Overview" })).toBeVisible();
  });

  test("Brand cannot access Admin-only pages", async ({ brandAPage }) => {
    await brandAPage.goto("/app/admin");
    await expect(brandAPage).toHaveURL(/\/app\/unauthorized$/);
  });

  test("Brand cannot access Creator-only pages", async ({ brandAPage }) => {
    await brandAPage.goto("/app/creator");
    await expect(brandAPage).toHaveURL(/\/app\/unauthorized$/);
  });

  test("backend independently rejects a Brand session calling an Admin-only API, not just the UI guard", async ({
    brandAPage,
  }) => {
    const res = await brandAPage.request.get(`${E2E_API_URL}/api/admin/brands`);
    expect([401, 403]).toContain(res.status());
  });
});
