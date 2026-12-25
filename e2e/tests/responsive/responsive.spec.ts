import { test, expect, type Page } from "@playwright/test";
import { E2E_IDENTITIES } from "../../helpers/environment";

/**
 * Representative responsive coverage (E2E Task 3, Phase L) — not exhaustive
 * cross-device coverage, and not a substitute for real-device/cross-browser
 * testing (Chromium viewport emulation only, as instructed). Covers the
 * public homepage/nav, the Start Campaign form, login, and one authenticated
 * dashboard (Creator) at each representative size.
 */
const VIEWPORTS = {
  mobileSmall: { width: 375, height: 812 },
  mobileLarge: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1280, height: 800 },
};

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
}

for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(`Responsive: ${name} (${viewport.width}x${viewport.height})`, () => {
    test.use({ viewport });

    test("homepage renders without horizontal overflow, and nav is usable", async ({ page }) => {
      await page.goto("/");
      await assertNoHorizontalOverflow(page);

      if (viewport.width < 1280) {
        // Below the xl: breakpoint — the hamburger menu is the real nav.
        const openMenu = page.getByRole("button", { name: "Open menu" });
        await expect(openMenu).toBeVisible();
        await openMenu.click();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await page.getByRole("button", { name: "Close menu" }).click();
        await expect(dialog).not.toBeVisible();
      } else {
        await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
      }
    });

    test("Start Campaign form fields remain visible and usable, no clipping", async ({ page }) => {
      await page.goto("/start-campaign");
      await assertNoHorizontalOverflow(page);
      await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
      const submitButton = page.getByRole("button", { name: "Send request" });
      await submitButton.scrollIntoViewIfNeeded();
      await expect(submitButton).toBeInViewport({ ratio: 0.1 });
    });

    test("login form remains visible and usable", async ({ page }) => {
      await page.goto("/login");
      await assertNoHorizontalOverflow(page);
      await expect(page.getByLabel("Email")).toBeVisible();
      await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    });

    test("authenticated Creator dashboard renders without overflow and keeps navigation reachable", async ({ browser }) => {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      await page.goto("/login");
      await page.getByLabel("Email").fill(E2E_IDENTITIES.creatorA.email);
      await page.getByLabel("Password", { exact: true }).fill(E2E_IDENTITIES.creatorA.password!);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(/\/app\/creator/);
      await assertNoHorizontalOverflow(page);

      if (viewport.width < 1024) {
        // Portal mobile drawer's own toggle (separate component from the
        // public MobileNav, confirmed via app-layout.tsx's aria-label).
        await expect(page.getByRole("button", { name: "Open navigation menu" })).toBeVisible();
      }
      await context.close();
    });
  });
}
