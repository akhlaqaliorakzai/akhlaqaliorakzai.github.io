import { test, expect } from "../../fixtures/base.fixture";

/**
 * QA Task 4 — additional, previously-uncovered Start Campaign form cases:
 * email-format validation, honeypot rejection, server-failure value
 * preservation, and a full real-browser fill→submit→success-view check
 * (PUB-021, PUB-024, PUB-027, PUB-028; feeds REG-005).
 */
async function fillValidForm(page: import("@playwright/test").Page, overrides: Record<string, string> = {}) {
  await page.getByLabel("Name", { exact: true }).fill(overrides.name ?? "E2E QA Tester");
  await page.getByLabel("Email").fill(overrides.email ?? `e2e-qa-${Date.now()}@creatorleague-e2e.test`);
  await page.getByLabel("Company or project name").fill(overrides.company ?? "E2E QA Co");
  await page
    .getByLabel("Campaign objective")
    .fill(overrides.objective ?? "Grow awareness for our new product launch across creator channels.");
  await page
    .getByLabel("Description and requirements")
    .fill(overrides.details ?? "We need three creators to post launch-day content across X and YouTube.");
}

test.describe("Start Campaign form: email format validation (PUB-021)", () => {
  test("an invalid email is rejected and the request is never sent", async ({ page }) => {
    await page.goto("/start-campaign");
    await fillValidForm(page, { email: "not-an-email" });

    let requestSent = false;
    await page.route("**/api/campaign-inquiries", (route) => {
      requestSent = true;
      return route.continue();
    });

    await page.getByRole("button", { name: "Send request" }).click();
    // The Email field is a native <input type="email">, so the browser's
    // own HTML5 constraint validation blocks submission (a native tooltip,
    // not a DOM text node) before React's handler — and, independently,
    // react-hook-form's zod resolver would reject it too if that layer were
    // ever reached. Either way, the field must be flagged invalid and no
    // request may be sent.
    const emailInput = page.getByLabel("Email");
    await expect(emailInput).toHaveJSProperty("validity.valid", false);
    await expect(page.getByRole("heading", { name: "Inquiry submitted successfully" })).not.toBeVisible();
    expect(requestSent).toBe(false);
  });
});

test.describe("Start Campaign form: honeypot rejection (PUB-027)", () => {
  test("a populated hidden honeypot field causes silent server-side rejection", async ({ page }) => {
    await page.goto("/start-campaign");
    await fillValidForm(page, { company: `E2E Honeypot Co ${Date.now()}` });

    // The field is aria-hidden/tabIndex=-1 (never reachable by a real
    // visitor) — force-filling it here is the deliberate DOM-level probe
    // described in the test plan's PUB-027 ("devtools-only check").
    await page.locator("#brand-phone").fill("555-0100", { force: true });

    const responsePromise = page.waitForResponse((res) => res.url().includes("/api/campaign-inquiries"));
    await page.getByRole("button", { name: "Send request" }).click();
    const response = await responsePromise;
    // Rejected, and the rejection must not single out "honeypot" by name
    // (not revealing the anti-spam mechanism to a bot).
    expect(response.ok()).toBe(false);
    const bodyText = await response.text().catch(() => "");
    expect(bodyText.toLowerCase()).not.toContain("honeypot");
    // No success view rendered.
    await expect(page.getByText("Inquiry submitted successfully")).not.toBeVisible();
  });
});

test.describe("Start Campaign form: server failure preserves entered values (PUB-028, REG-005)", () => {
  test("when the request never completes, field values remain and no false success is shown", async ({ page }) => {
    await page.goto("/start-campaign");
    const distinctCompany = `E2E Failure-Preserve Co ${Date.now()}`;
    await fillValidForm(page, { company: distinctCompany });

    // Abort the request at the network layer — a safe, fully reversible way
    // to simulate a dropped connection without touching the real backend.
    await page.route("**/api/campaign-inquiries", (route) => route.abort("failed"));

    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText(/couldn't confirm your submission/i)).toBeVisible();

    // Never claims success it can't prove.
    await expect(page.getByText("Inquiry submitted successfully")).not.toBeVisible();
    // Entered values remain, unchanged.
    await expect(page.getByLabel("Company or project name")).toHaveValue(distinctCompany);
  });
});

test.describe("Start Campaign form: full real-browser success path with a real reference id (PUB-024, REG-005)", () => {
  test("a genuinely valid submission shows the real server-confirmed reference id and offers both follow-up actions", async ({
    page,
  }) => {
    await page.goto("/start-campaign");
    const distinctCompany = `E2E Full-Submit Co ${Date.now()}`;
    await fillValidForm(page, { company: distinctCompany });

    await page.getByRole("button", { name: "Send request" }).click();

    await expect(page.getByRole("heading", { name: "Inquiry submitted successfully" })).toBeVisible();
    const referenceText = await page.getByText(/^Reference /).textContent();
    const referenceId = referenceText?.replace("Reference ", "").trim();
    expect(referenceId).toBeTruthy();
    expect(referenceId!.length).toBeGreaterThan(8); // a real id, not a placeholder

    await expect(page.getByRole("button", { name: "Submit another inquiry" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to homepage" })).toBeVisible();
  });
});
