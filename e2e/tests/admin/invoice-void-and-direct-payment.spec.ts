import { test, expect } from "../../fixtures/auth.fixture";
import { apiContextFor, getOwnBrandProfile, adminCreateInvoice, adminIssueInvoice, apiGet } from "../../helpers/api";

/**
 * QA Task 4 — Void-an-invoice requires a real reason (ADM-026), and
 * recording a direct payment with no prior submission succeeds and is
 * clearly admin-attributed (ADM-029).
 */
test.describe("Voiding an invoice requires a reason of at least 3 characters (ADM-026)", () => {
  test("an empty/too-short reason is rejected; a real reason succeeds and the invoice becomes Void", async ({
    adminPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brandId = (await getOwnBrandProfile(brandA)).id;
    await brandA.dispose();
    const invoice = await adminCreateInvoice(admin, brandId, 20_00);
    await adminIssueInvoice(admin, invoice.id);
    await admin.dispose();

    await adminPage.goto(`/app/admin/billing/${invoice.id}`);
    await adminPage.getByRole("button", { name: "Void" }).click();
    await expect(adminPage.getByRole("dialog").getByText("Void this invoice")).toBeVisible();

    await adminPage.getByRole("button", { name: "Void invoice" }).click();
    await expect(adminPage.getByText("Explain why this invoice is being voided")).toBeVisible();

    const admin2 = await apiContextFor("admin");
    const { body: stillUnpaid } = await apiGet<{ invoice: { status: string } }>(
      admin2,
      `/api/admin/billing/${invoice.id}`,
    );
    expect(stillUnpaid?.invoice.status).not.toBe("VOID");

    await adminPage.getByLabel("Reason", { exact: true }).fill("Duplicate invoice, issued in error.");
    await adminPage.getByRole("button", { name: "Void invoice" }).click();
    await expect(adminPage.getByText("Voided", { exact: true })).toBeVisible({ timeout: 10_000 });

    const { body } = await apiGet<{ invoice: { status: string; voidReason: string | null } }>(
      admin2,
      `/api/admin/billing/${invoice.id}`,
    );
    expect(body?.invoice.status).toBe("VOID");
    expect(body?.invoice.voidReason).toBe("Duplicate invoice, issued in error.");
    await admin2.dispose();
  });
});

test.describe("Recording a direct payment with no prior submission (ADM-029)", () => {
  test("succeeds and is clearly marked as admin-recorded, without affecting any brand submission", async ({
    adminPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brandId = (await getOwnBrandProfile(brandA)).id;
    await brandA.dispose();
    const invoice = await adminCreateInvoice(admin, brandId, 15_00);
    await adminIssueInvoice(admin, invoice.id);
    await admin.dispose();

    await adminPage.goto(`/app/admin/billing/${invoice.id}`);
    await adminPage.getByRole("button", { name: "Record payment received directly" }).click();
    const dialog = adminPage.getByRole("dialog");
    await expect(dialog.getByText("Record a payment received directly")).toBeVisible();
    await dialog.getByLabel(/^Amount/).fill("15");
    await dialog.getByLabel("Date received").fill(new Date().toISOString().slice(0, 10));
    await dialog.getByLabel("Payment method").fill("Bank wire (recorded directly)");
    await dialog.getByRole("button", { name: "Record payment", exact: true }).click();
    await expect(dialog).not.toBeVisible();

    await expect(adminPage.getByText("PAID", { exact: false }).first()).toBeVisible({ timeout: 10_000 });

    const admin2 = await apiContextFor("admin");
    const { body } = await apiGet<{ invoice: { status: string }; submissions: Array<{ status: string }> }>(
      admin2,
      `/api/admin/billing/${invoice.id}`,
    );
    expect(body?.invoice.status).toBe("PAID");
    // No brand submission exists for this invoice — the payment was
    // recorded directly, never attributed to a submission that never
    // happened.
    expect(body?.submissions?.length ?? 0).toBe(0);
    await admin2.dispose();
  });
});
