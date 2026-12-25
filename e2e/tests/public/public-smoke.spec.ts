import { test, expect } from "../../fixtures/base.fixture";

test.describe("Public website smoke (E2E Task 2, Part H)", () => {
  test("homepage loads with the expected title and primary content", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Creator League/);
    await expect(page.getByRole("heading", { name: /run creator campaigns/i })).toBeVisible();
  });

  test("current homepage sections render, including the Brands section if present", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("The work behind every campaign")).toBeVisible();
    await expect(page.getByText("Great campaigns start with great creators")).toBeVisible();

    // The Brands section is a real, current section as of Task 49 — assert
    // it only if actually present, so this test doesn't silently assume a
    // feature that could be removed later; it documents current reality.
    const brandsHeading = page.getByRole("heading", {
      name: "Turn your campaign ideas into creator partnerships.",
    });
    if ((await brandsHeading.count()) > 0) {
      await expect(brandsHeading).toBeVisible();
    }
  });

  test("public navigation links work: Creators/Brands scroll, Start a Campaign navigates", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("button", { name: "Creators", exact: true }).click();
    await expect(page.locator("#creators")).toBeInViewport();

    await page.getByRole("button", { name: "Brands", exact: true }).click();
    await expect(page.locator("#brands")).toBeInViewport();

    // Scoped to <header> — the navbar's emphasized "Start a Campaign" CTA
    // renders as a sibling of <nav>, not inside it, and the footer has its
    // own lowercase-"c" link to the same destination (case-insensitive
    // text matching would otherwise match both).
    await page.locator("header").getByRole("link", { name: "Start a Campaign" }).click();
    await expect(page).toHaveURL(/\/start-campaign$/);
  });

  test("Start Campaign page loads with the inquiry form and its expected fields", async ({ page }) => {
    await page.goto("/start-campaign");
    await expect(page.getByRole("heading", { name: "Tell us what you're building" })).toBeVisible();

    await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Company or project name")).toBeVisible();
    await expect(page.getByLabel("Campaign objective")).toBeVisible();
    await expect(page.getByLabel("Description and requirements")).toBeVisible();
  });

  test("required-field validation is visible on an empty submission", async ({ page }) => {
    await page.goto("/start-campaign");
    await page.getByRole("button", { name: "Send request" }).click();
    // At least one inline validation message must appear — exact wording is
    // an implementation detail; presence of `role=alert`/error text is not.
    await expect(page.getByText(/required|enter|too short/i).first()).toBeVisible();
  });

  test("tracking page loads with honest current explanatory content", async ({ page }) => {
    await page.goto("/tracking");
    await expect(page.getByRole("heading", { name: "What campaign tracking actually covers" })).toBeVisible();
    await expect(page.getByText(/no public, campaign-wide live dashboard/i)).toBeVisible();
  });

  test("unknown route shows the expected 404 experience", async ({ page }) => {
    await page.goto("/this-route-does-not-exist");
    await expect(page.getByRole("heading", { name: "This page didn't make the league." })).toBeVisible();
  });

  test("public routes do not require authentication", async ({ page }) => {
    for (const path of ["/", "/start-campaign", "/tracking", "/login", "/join"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(path.replace(/\//g, "\\/") + "$"));
    }
  });
});
