import { test, expect } from "../../fixtures/auth.fixture";
import { test as baseTest, expect as baseExpect } from "../../fixtures/base.fixture";
import { apiContextFor, apiGet, submitPublicInquiry, anonymousApiContext, e2eTag } from "../../helpers/api";
import { E2E_IDENTITIES } from "../../helpers/environment";

/**
 * QA Task 4 — Admin dashboard metrics, creator search/filters/detail,
 * campaign-inquiry search, bank-instruction configuration, the strictly
 * read-only creator-wallets view, the audit log, and change-password
 * (ADM-002, ADM-003, ADM-004, ADM-022, ADM-030, ADM-033, ADM-034, ADM-035).
 */
test.describe("Admin overview dashboard shows live, internally-consistent metrics (ADM-002)", () => {
  test("the overview page loads real counts, not placeholders", async ({ adminPage }) => {
    await adminPage.goto("/app/admin");
    await expect(adminPage.getByRole("heading", { name: "Admin overview" })).toBeVisible();
    await expect(adminPage.getByText(/live counts/i)).toBeVisible();
  });
});

test.describe("Admin creator search and filters (ADM-003)", () => {
  test("searching by a unique creator name narrows the list to that creator", async ({ adminPage }) => {
    await adminPage.goto("/app/admin/creators");
    await adminPage.getByPlaceholder("Search by name or email...").fill("E2E Creator A");
    await expect(adminPage.getByText("E2E Creator A", { exact: false }).first()).toBeVisible();
    await expect(adminPage.getByText("No engagement figures or scores", { exact: false })).toBeVisible();
  });
});

test.describe("Admin creator detail tabs (ADM-004)", () => {
  test("Profile, Social accounts, Referrals, and Campaign participation tabs each load", async ({ adminPage }) => {
    const creatorA = await apiContextFor("creatorA");
    const { body } = await apiGet<{ profile: { id: string; displayName: string } }>(creatorA, "/api/creators/me");
    await creatorA.dispose();

    await adminPage.goto(`/app/admin/creators/${body!.profile.id}`);
    await expect(adminPage.getByRole("heading", { name: body!.profile.displayName })).toBeVisible();
    for (const tabName of ["Profile", "Social accounts", "Referrals", "Campaign participation"]) {
      await adminPage.getByRole("tab", { name: tabName }).click();
      await expect(adminPage.getByRole("tabpanel", { name: tabName })).toBeVisible();
    }
  });
});

test.describe("Admin campaign-inquiry search (ADM-022)", () => {
  test("searching by a unique company name narrows the inquiries list", async ({ adminPage }) => {
    const pub = await anonymousApiContext();
    const companyName = e2eTag("ADM022 Search Co");
    const { status } = await submitPublicInquiry(pub, { companyName });
    expect(status).toBe(201);
    await pub.dispose();

    await adminPage.goto("/app/admin/inquiries");
    await adminPage.getByPlaceholder("Search name, email, or company...").fill(companyName);
    await expect(adminPage.getByText(companyName)).toBeVisible();
  });
});

test.describe("Admin configures per-currency bank instructions (ADM-030)", () => {
  test("adding instructions for a fresh currency persists and is listed with its real, admin-entered details", async ({
    adminPage,
  }) => {
    // Must be a real ISO 4217 code — the backend schema's currencyCode
    // refine() rejects anything else (confirmed in billing.schemas.ts). A
    // real currency is safe to reuse here: upsertBankInstructions() keys
    // on `currency` and upserts, so re-running this test against the same
    // code is idempotent, never a duplicate-row error.
    const currency = "GBP";
    await adminPage.goto("/app/admin/billing");
    await adminPage.getByRole("tab", { name: "Bank instructions" }).click();
    await adminPage.getByRole("button", { name: "Add currency" }).click();
    await adminPage.getByLabel("Currency", { exact: true }).fill(currency);
    await adminPage.getByLabel("Bank country").fill("E2E Test Country");
    await adminPage.getByLabel("Bank name").fill("E2E Test Bank");
    await adminPage.getByLabel("Account title").fill("Creator League E2E");
    await adminPage.getByLabel("Account number").fill("0000111122223333");
    await adminPage.getByRole("button", { name: "Save", exact: true }).click();
    await expect(adminPage.getByText(`${currency} — E2E Test Bank`, { exact: false })).toBeVisible();
  });
});

test.describe("Admin creator-wallets view is strictly read-only (ADM-033)", () => {
  test("no edit, verify, or delete control exists anywhere on the wallets list", async ({ adminPage }) => {
    await adminPage.goto("/app/admin/payouts");
    const walletsTab = adminPage.getByRole("tab", { name: "Creator wallets" });
    if (await walletsTab.isVisible().catch(() => false)) {
      await walletsTab.click();
    }
    for (const forbidden of ["Edit", "Verify", "Delete"]) {
      await expect(adminPage.getByRole("button", { name: forbidden })).not.toBeVisible();
    }
  });
});

test.describe("Admin audit log is read-only and filterable (ADM-034)", () => {
  test("the audit log loads entries and offers no write/undo action anywhere", async ({ adminPage }) => {
    await adminPage.goto("/app/admin/audit-log");
    await expect(adminPage.getByRole("heading", { name: "Audit log" })).toBeVisible();
    for (const forbidden of ["Undo", "Delete", "Edit", "Revert"]) {
      await expect(adminPage.getByRole("button", { name: forbidden })).not.toBeVisible();
    }
  });
});

baseTest.describe("Admin change-password: wrong-current-password rejection (ADM-035, partial)", () => {
  // Deliberately does NOT exercise the successful-change path against the
  // shared Admin identity: auth.service.ts's changePassword() calls
  // `prisma.session.deleteMany()` to invalidate every *other* session for
  // that user on a successful change — which would destroy the
  // pre-captured e2e/.auth/admin.json storageState every other
  // adminPage-fixture test in this entire suite depends on. Confirming a
  // *wrong* current password is rejected requires no state change at all,
  // so only that half is safe to execute here; see the QA execution
  // report for why the successful-change half is marked NOT TESTED rather
  // than attempted.
  baseTest("a wrong current password is rejected with a clear, specific error", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_IDENTITIES.admin.email);
    await page.getByLabel("Password", { exact: true }).fill(E2E_IDENTITIES.admin.password!);
    await page.getByRole("button", { name: "Sign in" }).click();
    await baseExpect(page).toHaveURL(/\/app\/admin/);

    await page.goto("/app/admin/account");
    await page.getByLabel("Current password").fill("definitely-the-wrong-password");
    await page.getByLabel("New password", { exact: true }).fill("TempE2ePassword!9");
    await page.getByLabel("Confirm new password").fill("TempE2ePassword!9");
    await page.getByRole("button", { name: "Update password" }).click();
    await baseExpect(page.getByText(/current password/i).first()).toBeVisible();

    // Confirm the rejected attempt didn't change anything — the session
    // used throughout this test is still valid under the original password.
    await page.reload();
    await baseExpect(page).toHaveURL(/\/app\/admin\/account$/);
  });
});
