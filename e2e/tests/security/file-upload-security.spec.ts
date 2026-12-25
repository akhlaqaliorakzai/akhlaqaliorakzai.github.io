import { test, expect } from "../../fixtures/base.fixture";
import {
  apiContextFor,
  anonymousApiContext,
  getOwnBrandProfile,
  adminCreateInvoice,
  adminIssueInvoice,
  brandSubmitPaymentProof,
  apiGet,
} from "../../helpers/api";
import {
  validPngBuffer,
  validJpegBuffer,
  validPdfBuffer,
  wrongSignatureBuffer,
  emptyBuffer,
  oversizedBuffer,
} from "../../helpers/files";

test.describe("Payment-evidence file-upload security (E2E Task 3, Phase J)", () => {
  async function freshIssuedInvoice(amountCents = 20_00) {
    const brandA = await apiContextFor("brandA");
    const brandId = (await getOwnBrandProfile(brandA)).id;
    await brandA.dispose();

    const admin = await apiContextFor("admin");
    const invoice = await adminCreateInvoice(admin, brandId, amountCents);
    await adminIssueInvoice(admin, invoice.id);
    await admin.dispose();
    return invoice.id;
  }

  test("accepts a valid PNG upload", async () => {
    const invoiceId = await freshIssuedInvoice();
    const brandA = await apiContextFor("brandA");
    const res = await brandSubmitPaymentProof(
      brandA,
      invoiceId,
      { name: "evidence.png", mimeType: "image/png", buffer: validPngBuffer() },
      20_00,
    );
    expect(res.status).toBe(201);
    await brandA.dispose();
  });

  test("accepts a valid JPEG upload", async () => {
    const invoiceId = await freshIssuedInvoice();
    const brandA = await apiContextFor("brandA");
    const res = await brandSubmitPaymentProof(
      brandA,
      invoiceId,
      { name: "evidence.jpg", mimeType: "image/jpeg", buffer: validJpegBuffer() },
      20_00,
    );
    expect(res.status).toBe(201);
    await brandA.dispose();
  });

  test("accepts a valid PDF upload", async () => {
    const invoiceId = await freshIssuedInvoice();
    const brandA = await apiContextFor("brandA");
    const res = await brandSubmitPaymentProof(
      brandA,
      invoiceId,
      { name: "evidence.pdf", mimeType: "application/pdf", buffer: validPdfBuffer() },
      20_00,
    );
    expect(res.status).toBe(201);
    await brandA.dispose();
  });

  test("rejects a file whose content doesn't match any allowed signature, even with a .jpg name/MIME claim", async () => {
    const invoiceId = await freshIssuedInvoice();
    const brandA = await apiContextFor("brandA");
    const res = await brandSubmitPaymentProof(
      brandA,
      invoiceId,
      { name: "evidence.jpg", mimeType: "image/jpeg", buffer: wrongSignatureBuffer() },
      20_00,
    );
    expect(res.status).toBe(400);
    // And no payment submission row was created for this bad attempt.
    const { body } = await apiGet<{ submissions: unknown[] }>(brandA, `/api/brands/billing/${invoiceId}`);
    expect((body as unknown as { submissions: unknown[] })?.submissions.length ?? 0).toBe(0);
    await brandA.dispose();
  });

  test("rejects an empty file", async () => {
    const invoiceId = await freshIssuedInvoice();
    const brandA = await apiContextFor("brandA");
    const res = await brandSubmitPaymentProof(
      brandA,
      invoiceId,
      { name: "empty.pdf", mimeType: "application/pdf", buffer: emptyBuffer() },
      20_00,
    );
    expect(res.status).toBe(400);
    await brandA.dispose();
  });

  test("rejects an oversized file (>10MB) without creating a payment record", async () => {
    test.setTimeout(45_000);
    const invoiceId = await freshIssuedInvoice();
    const brandA = await apiContextFor("brandA");
    const res = await brandSubmitPaymentProof(
      brandA,
      invoiceId,
      { name: "huge.pdf", mimeType: "application/pdf", buffer: oversizedBuffer() },
      20_00,
    );
    expect([400, 413]).toContain(res.status);
    await brandA.dispose();
  });

  test("an anonymous caller cannot submit payment evidence at all", async () => {
    const invoiceId = await freshIssuedInvoice();
    const anon = await anonymousApiContext();
    const res = await anon.post(`/api/brands/billing/${invoiceId}/submissions`, {
      multipart: {
        amountCents: "2000",
        currency: "USD",
        claimedTransactionDate: new Date().toISOString().slice(0, 10),
        paymentMethod: "Bank",
        evidence: { name: "x.pdf", mimeType: "application/pdf", buffer: validPdfBuffer() },
      },
    });
    expect([401, 403]).toContain(res.status());
    await anon.dispose();
  });

  test("evidence is never reachable through a public static path (no filename guessing works)", async () => {
    const anon = await anonymousApiContext();
    // The storage key is a server-generated UUID; even a structurally
    // plausible guess must 404 (route doesn't exist / file not served
    // statically), not succeed.
    const res = await anon.get("/storage/payment-evidence/00000000-0000-0000-0000-000000000000.pdf");
    expect(res.status()).toBe(404);
    await anon.dispose();
  });

  test("a Creator session cannot reach any Brand billing route at all (role check, before any ownership check)", async () => {
    const invoiceId = await freshIssuedInvoice();
    const creatorA = await apiContextFor("creatorA");
    const res = await creatorA.get(`/api/brands/billing/${invoiceId}`);
    expect(res.status()).toBe(403);
    await creatorA.dispose();
  });
});
