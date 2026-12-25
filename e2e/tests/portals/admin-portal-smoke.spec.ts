import { test, expect } from "../../fixtures/auth.fixture";
import { E2E_API_URL, E2E_IDENTITIES } from "../../helpers/environment";

test.describe("Admin portal smoke (E2E Task 2, Part I)", () => {
  test("Admin signs in via the real login form and reaches the Admin portal", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_IDENTITIES.admin.email);
    await page.getByLabel("Password", { exact: true }).fill(E2E_IDENTITIES.admin.password!);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/app\/admin/);
  });

  test("Admin can load the main Admin dashboard", async ({ adminPage }) => {
    await adminPage.goto("/app/admin");
    await expect(adminPage).toHaveURL(/\/app\/admin$/);
    await expect(adminPage.getByRole("heading", { name: "Admin overview" })).toBeVisible();
  });

  test("Admin access is not blocked by Creator or Brand role restrictions", async ({ adminPage }) => {
    await adminPage.goto("/app/admin/creators");
    await expect(adminPage).not.toHaveURL(/\/app\/unauthorized$/);
    await adminPage.goto("/app/admin/brands");
    await expect(adminPage).not.toHaveURL(/\/app\/unauthorized$/);
  });

  test("Admin's own session is accepted by an Admin-only API", async ({ adminPage }) => {
    const res = await adminPage.request.get(`${E2E_API_URL}/api/admin/creators`);
    expect(res.ok()).toBeTruthy();
  });
});
