import { test, expect } from "../../fixtures/base.fixture";

test.describe("Unauthenticated access to protected routes (E2E Task 2, Part I)", () => {
  for (const [label, path] of [
    ["Creator", "/app/creator"],
    ["Brand", "/app/brand"],
    ["Admin", "/app/admin"],
  ] as const) {
    test(`anonymous visitor to a protected ${label} route is redirected to /login, not shown ${label} content`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    });
  }

  test("public pages remain accessible without authentication", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /run creator campaigns/i })).toBeVisible();
  });

  test("invalid credentials produce a visible, honest error — no redirect into the app", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("nobody@creatorleague-e2e.test");
    await page.getByLabel("Password", { exact: true }).fill("definitely-wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByText("Couldn't sign in")).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });
});
