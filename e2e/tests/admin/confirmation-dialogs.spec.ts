import { test, expect } from "../../fixtures/auth.fixture";
import {
  apiContextFor,
  getOwnCreatorProfile,
  getOwnBrandProfile,
  adminCreateInvoice,
  adminIssueInvoice,
  brandSubmitPaymentProof,
  adminCreateInvitationViaApi,
  apiGet,
  e2eTag,
} from "../../helpers/api";
import { validPdfBuffer } from "../../helpers/files";

/**
 * Admin confirmation-dialog browser coverage (E2E Task 5). Every "real"
 * confirmation dialog below is the shared `ConfirmDialog` component
 * (src/components/shared/confirm-dialog.tsx) — Cancel/confirm button text
 * and dialog role are asserted generically since that component's markup
 * is itself shared across every action tested here.
 */
test.describe("Creator deactivation/reactivation confirmation (E2E Task 5)", () => {
  test("dialog opens with the correct entity, cancel sends no request, confirm deactivates and persists", async ({ adminPage }) => {
    const creatorB = await apiContextFor("creatorB");
    const profile = await getOwnCreatorProfile(creatorB);
    await creatorB.dispose();

    await adminPage.goto(`/app/admin/creators/${profile.id}`);
    await expect(adminPage.getByRole("heading", { name: profile.displayName })).toBeVisible();

    const deactivateButton = adminPage.getByRole("button", { name: "Deactivate" });
    await deactivateButton.click();

    const dialog = adminPage.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Deactivate this account?")).toBeVisible();
    await expect(dialog.getByText(profile.displayName, { exact: false })).toBeVisible();

    // Cancel first — must close without sending any mutation.
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).not.toBeVisible();

    const admin = await apiContextFor("admin");
    const { body: stillActive } = await apiGet<{ creator: { user: { isActive: boolean } } }>(admin, `/api/admin/creators/${profile.id}`);
    expect(stillActive?.creator.user.isActive).toBe(true);
    await admin.dispose();

    // Now actually confirm.
    await deactivateButton.click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Deactivate" }).click();
    await expect(adminPage.getByRole("dialog")).not.toBeVisible();
    await expect(adminPage.getByRole("button", { name: "Reactivate" })).toBeVisible();

    const admin2 = await apiContextFor("admin");
    const { body: deactivated } = await apiGet<{ creator: { user: { isActive: boolean } } }>(admin2, `/api/admin/creators/${profile.id}`);
    expect(deactivated?.creator.user.isActive).toBe(false);

    // Clean up: reactivate so this seeded identity remains usable for any
    // later test run (the five seeded identities are reused across the
    // whole E2E suite, not per-test disposable records).
    await adminPage.getByRole("button", { name: "Reactivate" }).click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Reactivate" }).click();
    await expect(adminPage.getByRole("button", { name: "Deactivate" })).toBeVisible();
    const { body: reactivated } = await apiGet<{ creator: { user: { isActive: boolean } } }>(admin2, `/api/admin/creators/${profile.id}`);
    expect(reactivated?.creator.user.isActive).toBe(true);
    await admin2.dispose();
  });
});

test.describe("Brand deactivation/reactivation confirmation (E2E Task 5)", () => {
  test("dialog opens, cancel is a no-op, confirm deactivates and reactivates with persisted state", async ({ adminPage }) => {
    const brandB = await apiContextFor("brandB");
    const brand = await getOwnBrandProfile(brandB);
    await brandB.dispose();

    await adminPage.goto("/app/admin/brands");
    // The brand list is paginated and searchable — search narrows the
    // server-side result to this one brand, so the row locator below
    // doesn't depend on which page it would otherwise land on.
    await adminPage.getByPlaceholder("Search by company, contact, or email...").fill(brand.companyName);
    const row = adminPage.getByTestId("brand-row").filter({ hasText: brand.companyName });
    await expect(row).toBeVisible();

    await row.getByRole("button", { name: "Deactivate" }).click();
    const dialog = adminPage.getByRole("dialog");
    await expect(dialog.getByText("Deactivate this account?")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).not.toBeVisible();

    await row.getByRole("button", { name: "Deactivate" }).click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Deactivate" }).click();
    await expect(row.getByRole("button", { name: "Reactivate" })).toBeVisible();

    const admin = await apiContextFor("admin");
    const { body } = await apiGet<{ brand: { user: { isActive: boolean } } }>(admin, `/api/admin/brands/${brand.id}`);
    expect(body?.brand.user.isActive).toBe(false);

    // Clean up: reactivate.
    await row.getByRole("button", { name: "Reactivate" }).click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Reactivate" }).click();
    await expect(row.getByRole("button", { name: "Deactivate" })).toBeVisible();
    const { body: after } = await apiGet<{ brand: { user: { isActive: boolean } } }>(admin, `/api/admin/brands/${brand.id}`);
    expect(after?.brand.user.isActive).toBe(true);
    await admin.dispose();
  });
});

test.describe("Brand invitation revocation confirmation (E2E Task 5)", () => {
  test("dialog shows the correct invitation, cancel sends no request, confirm revokes and persists", async ({ adminPage }) => {
    const admin = await apiContextFor("admin");
    const companyName = e2eTag("Revoke-Dialog Co");
    await adminCreateInvitationViaApi(admin, {
      email: `e2e-revoke-${Date.now()}@creatorleague-e2e.test`,
      companyName,
      contactName: "E2E Contact",
    });
    await admin.dispose();

    await adminPage.goto("/app/admin/brands");
    const row = adminPage.getByTestId("invitation-row").filter({ hasText: companyName });
    await expect(row).toBeVisible();

    await row.getByRole("button", { name: "Revoke" }).click();
    const dialog = adminPage.getByRole("dialog");
    await expect(dialog.getByText("Revoke this invitation?")).toBeVisible();
    await expect(dialog.getByText(companyName, { exact: false })).toBeVisible();

    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).not.toBeVisible();
    await expect(row.getByRole("button", { name: "Revoke" })).toBeVisible(); // still revocable — cancel sent nothing

    await row.getByRole("button", { name: "Revoke" }).click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Revoke" }).click();
    await expect(row.getByText("Revoked")).toBeVisible();
  });
});

test.describe("Invoice issuance confirmation (E2E Task 5)", () => {
  test("dialog opens, cancel leaves the invoice DRAFT, confirm issues it", async ({ adminPage }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brandId = (await getOwnBrandProfile(brandA)).id;
    await brandA.dispose();
    const invoice = await adminCreateInvoice(admin, brandId, 40_00);
    await admin.dispose();

    await adminPage.goto(`/app/admin/billing/${invoice.id}`);
    await adminPage.getByRole("button", { name: "Issue invoice" }).click();
    const dialog = adminPage.getByRole("dialog");
    await expect(dialog.getByText("Issue this invoice?")).toBeVisible();

    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).not.toBeVisible();

    const admin2 = await apiContextFor("admin");
    const { body: stillDraft } = await apiGet<{ invoice: { status: string } }>(admin2, `/api/admin/billing/${invoice.id}`);
    expect(stillDraft?.invoice.status).toBe("DRAFT");
    await admin2.dispose();

    await adminPage.getByRole("button", { name: "Issue invoice" }).click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Issue invoice" }).click();
    await expect(adminPage.getByRole("button", { name: "Issue invoice" })).not.toBeVisible();
  });
});

test.describe("Brand payment Verify/Reject confirmation (E2E Task 6, Defect A — fixed)", () => {
  // Task 48 identified this gap; Task 48.1 did not fix it; E2E Task 5
  // re-confirmed it was still present. E2E Task 6 added a ConfirmDialog for
  // both actions in src/features/billing/components/admin-submissions-panel.tsx.
  // These tests replace Task 5's "CONFIRMED GAP" test, which documented the
  // (now-fixed) absence of any confirmation step.
  test("Verify: dialog opens identifying the submission, cancel sends no request, confirming verifies it", async ({ adminPage }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brandId = (await getOwnBrandProfile(brandA)).id;
    const invoice = await adminCreateInvoice(admin, brandId, 30_00);
    await adminIssueInvoice(admin, invoice.id);
    const submit = await brandSubmitPaymentProof(
      brandA,
      invoice.id,
      { name: "evidence.pdf", mimeType: "application/pdf", buffer: validPdfBuffer() },
      30_00,
    );
    await brandA.dispose();
    expect(submit.status).toBe(201);
    await admin.dispose();

    await adminPage.goto(`/app/admin/billing/${invoice.id}`);
    await adminPage.getByRole("button", { name: "Verify payment" }).click();

    const dialog = adminPage.getByRole("dialog");
    await expect(dialog.getByText("Verify this payment?")).toBeVisible();
    await expect(dialog).toContainText("$30.00"); // identifies the actual submission, not a generic prompt

    // Cancel first — must send no request and leave the invoice untouched.
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).not.toBeVisible();

    const admin2 = await apiContextFor("admin");
    const { body: stillUnpaid } = await apiGet<{ invoice: { status: string } }>(admin2, `/api/admin/billing/${invoice.id}`);
    expect(stillUnpaid?.invoice.status).not.toBe("PAID");
    await admin2.dispose();

    // Now actually confirm.
    await adminPage.getByRole("button", { name: "Verify payment" }).click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Verify payment" }).click();
    await expect(adminPage.getByRole("dialog")).not.toBeVisible();
    await expect(adminPage.getByText("Verified", { exact: true })).toBeVisible({ timeout: 10_000 });

    const admin3 = await apiContextFor("admin");
    const { body } = await apiGet<{ invoice: { status: string } }>(admin3, `/api/admin/billing/${invoice.id}`);
    expect(body?.invoice.status).toBe("PAID");
    await admin3.dispose();
  });

  test("Reject: dialog opens identifying the submission and distinguishes rejection from verification, cancel sends no request, confirming rejects it", async ({ adminPage }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brandId = (await getOwnBrandProfile(brandA)).id;
    const invoice = await adminCreateInvoice(admin, brandId, 45_00);
    await adminIssueInvoice(admin, invoice.id);
    const submit = await brandSubmitPaymentProof(
      brandA,
      invoice.id,
      { name: "evidence-2.pdf", mimeType: "application/pdf", buffer: validPdfBuffer() },
      45_00,
    );
    await brandA.dispose();
    expect(submit.status).toBe(201);
    await admin.dispose();

    await adminPage.goto(`/app/admin/billing/${invoice.id}`);
    await adminPage.getByPlaceholder(/notes \(required to reject/i).fill("Evidence doesn't match the claimed amount.");
    await adminPage.getByRole("button", { name: "Reject" }).click();

    const dialog = adminPage.getByRole("dialog");
    await expect(dialog.getByText("Reject this payment?")).toBeVisible();
    await expect(dialog).toContainText("$45.00");

    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).not.toBeVisible();

    const admin2 = await apiContextFor("admin");
    const { body: stillPending } = await apiGet<{ items: Array<{ status: string }> }>(
      admin2,
      `/api/admin/billing/submissions?invoiceId=${invoice.id}`,
    );
    expect(stillPending?.items[0]?.status).toBe("SUBMITTED");
    await admin2.dispose();

    await adminPage.getByRole("button", { name: "Reject" }).click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Reject" }).click();
    await expect(adminPage.getByRole("dialog")).not.toBeVisible();
    await expect(adminPage.getByText("Rejected", { exact: true })).toBeVisible({ timeout: 10_000 });

    const admin3 = await apiContextFor("admin");
    const { body } = await apiGet<{ items: Array<{ status: string }> }>(
      admin3,
      `/api/admin/billing/submissions?invoiceId=${invoice.id}`,
    );
    expect(body?.items[0]?.status).toBe("REJECTED");
    await admin3.dispose();
  });
});
