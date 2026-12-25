import { test, expect } from "../../fixtures/base.fixture";
import {
  apiContextFor,
  getOwnBrandProfile,
  adminCreateInvoice,
  adminIssueInvoice,
  brandSubmitPaymentProof,
  adminVerifyPaymentSubmission,
  adminRejectPaymentSubmission,
  apiGet,
} from "../../helpers/api";
import { validPdfBuffer } from "../../helpers/files";

test.describe.serial("XPT-006a: Brand payment evidence -> Admin verification (E2E Task 3)", () => {
  let brandId: string;
  let invoiceId: string;
  let submissionId: string;
  const amountCents = 150_00;

  test.beforeAll(async () => {
    const brandA = await apiContextFor("brandA");
    brandId = (await getOwnBrandProfile(brandA)).id;
    await brandA.dispose();

    const admin = await apiContextFor("admin");
    const invoice = await adminCreateInvoice(admin, brandId, amountCents);
    invoiceId = invoice.id;
    const issue = await adminIssueInvoice(admin, invoiceId);
    expect(issue.status).toBe(200);
    expect(issue.body?.invoice.status).toBe("UNPAID");
    await admin.dispose();
  });

  test("Brand A sees the issued invoice and uploads valid payment evidence", async () => {
    const brandA = await apiContextFor("brandA");
    const { body } = await apiGet<{ invoice: { id: string; status: string } }>(brandA, `/api/brands/billing/${invoiceId}`);
    expect(body?.invoice.status).toBe("UNPAID");

    const submit = await brandSubmitPaymentProof(
      brandA,
      invoiceId,
      { name: "receipt.pdf", mimeType: "application/pdf", buffer: validPdfBuffer() },
      amountCents,
    );
    expect(submit.status).toBe(201);
    submissionId = (submit.body as { submission: { id: string } }).submission.id;
    await brandA.dispose();
  });

  test("Admin sees the submission, opens the evidence, and verifies it", async () => {
    const admin = await apiContextFor("admin");
    const { body: list } = await apiGet<{ items: Array<{ id: string }> }>(admin, "/api/admin/billing/submissions");
    expect(list?.items.some((s) => s.id === submissionId)).toBe(true);

    const evidence = await admin.get(`/api/admin/billing/submissions/${submissionId}/evidence`);
    expect(evidence.status()).toBe(200);
    expect(evidence.headers()["content-disposition"]).toContain("attachment");

    const verify = await adminVerifyPaymentSubmission(admin, submissionId);
    expect(verify.status).toBe(200);
    await admin.dispose();
  });

  test("Brand A sees the invoice move to PAID (the sum of verified payments covers it)", async () => {
    const brandA = await apiContextFor("brandA");
    const { body } = await apiGet<{ invoice: { status: string } }>(brandA, `/api/brands/billing/${invoiceId}`);
    expect(body?.invoice.status).toBe("PAID");
    await brandA.dispose();
  });
});

test.describe.serial("XPT-006b: Brand payment evidence -> Admin rejection (E2E Task 3)", () => {
  let brandId: string;
  let invoiceId: string;
  let submissionId: string;
  const amountCents = 75_00;

  test.beforeAll(async () => {
    const brandA = await apiContextFor("brandA");
    brandId = (await getOwnBrandProfile(brandA)).id;
    await brandA.dispose();

    const admin = await apiContextFor("admin");
    const invoice = await adminCreateInvoice(admin, brandId, amountCents);
    invoiceId = invoice.id;
    await adminIssueInvoice(admin, invoiceId);
    await admin.dispose();

    const brandA2 = await apiContextFor("brandA");
    const submit = await brandSubmitPaymentProof(
      brandA2,
      invoiceId,
      { name: "receipt.pdf", mimeType: "application/pdf", buffer: validPdfBuffer() },
      amountCents,
    );
    submissionId = (submit.body as { submission: { id: string } }).submission.id;
    await brandA2.dispose();
  });

  test("Admin rejects the submission with a reason — invoice amount stays untouched", async () => {
    const admin = await apiContextFor("admin");
    const reject = await adminRejectPaymentSubmission(admin, submissionId, "Receipt amount does not match invoice.");
    expect(reject.status).toBe(200);

    const { body } = await apiGet<{ invoice: { status: string } }>(admin, `/api/admin/billing/${invoiceId}`);
    expect(body?.invoice.status).toBe("UNPAID"); // unchanged — rejection never marks it paid
    await admin.dispose();
  });

  test("Brand A sees the rejected status", async () => {
    const brandA = await apiContextFor("brandA");
    const { body } = await apiGet<{
      invoice: { status: string };
      submissions: Array<{ id: string; status: string }>;
    }>(brandA, `/api/brands/billing/${invoiceId}`);
    expect(body?.submissions.find((s) => s.id === submissionId)?.status).toBe("REJECTED");
    await brandA.dispose();
  });
});
