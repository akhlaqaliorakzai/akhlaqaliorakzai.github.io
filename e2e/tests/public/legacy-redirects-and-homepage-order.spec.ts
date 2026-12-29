import { test, expect } from "../../fixtures/base.fixture";

/**
 * QA Task 4 — new browser coverage for two gaps the existing E2E suite
 * (E2E Tasks 2/3/5) never exercised: (1) the homepage's actual section
 * document order (PUB-001), and (2) the legacy /projects and /creators
 * route redirects (PUB-016/017/018, REG-010). Both map to real,
 * documented behavior in docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_MANUAL_E2E_TEST_PLAN.md.
 */
test.describe("Homepage section order (PUB-001)", () => {
  test("every homepage section id appears in the exact documented document order", async ({ page }) => {
    await page.goto("/");
    const order = [
      "home",
      "projects",
      "brands",
      "creators",
      "how-it-works",
      "campaign-performance",
      "benefits",
      "pricing",
      "faq",
      "start-campaign",
    ];
    const positions: number[] = [];
    for (const id of order) {
      const el = page.locator(`#${id}`);
      await expect(el).toHaveCount(1);
      const box = await el.evaluate((node) => node.getBoundingClientRect().top + window.scrollY);
      positions.push(box);
    }
    for (let i = 1; i < positions.length; i++) {
      expect(positions[i]).toBeGreaterThan(positions[i - 1]);
    }
  });
});

test.describe("Legacy /projects redirect (PUB-016, REG-010)", () => {
  test("navigating to /projects redirects to the homepage Projects section via history replacement", async ({ page }) => {
    await page.goto("/projects");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#projects")).toBeInViewport();

    // History replacement means Back should not return to /projects.
    await page.goto("/tracking"); // push a second entry so Back has somewhere real to go
    await page.goBack();
    await expect(page).not.toHaveURL(/\/projects$/);
  });

  test("navigating to /projects/:slug redirects the same way regardless of slug value", async ({ page }) => {
    await page.goto("/projects/anything-at-all");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#projects")).toBeInViewport();
  });
});

test.describe("Legacy /creators redirect (PUB-018, REG-010)", () => {
  test("navigating to /creators redirects to the homepage Creators section", async ({ page }) => {
    await page.goto("/creators");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#creators")).toBeInViewport();
  });

  test("navigating to /creators/:slug redirects the same way regardless of slug value", async ({ page }) => {
    await page.goto("/creators/anyone");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#creators")).toBeInViewport();
  });
});
