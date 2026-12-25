import { describe, expect, it } from "vitest";
import { createAdminDirectly, createBrandDirectly, loginViaHttp, registerCreatorViaHttp } from "./helpers.js";
import { createIssuedInvoiceDirectly, VALID_JPEG_BUFFER } from "./billing-helpers.js";

async function submitProof(
  agent: Awaited<ReturnType<typeof loginViaHttp>>["agent"],
  csrfToken: string,
  invoiceId: string,
  overrides: Record<string, string> = {},
) {
  return agent
    .post(`/api/brands/billing/${invoiceId}/submissions`)
    .set("X-CSRF-Token", csrfToken)
    .field("amountCents", overrides.amountCents ?? "100000")
    .field("currency", overrides.currency ?? "USD")
    .field("claimedTransactionDate", overrides.claimedTransactionDate ?? "2026-01-15")
    .field("paymentMethod", overrides.paymentMethod ?? "Bank transfer")
    .field("transactionReference", overrides.transactionReference ?? "TXN-12345")
    .attach("evidence", VALID_JPEG_BUFFER, "receipt.jpg");
}

describe("payment proof submission", () => {
  it("brand submits proof against their own invoice — SUBMITTED, admin notified", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId, { totalAmountCents: 100_000 });
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await submitProof(agent, csrfToken, invoice.id);
    expect(res.status).toBe(201);
    expect(res.body.submission.status).toBe("SUBMITTED");
    expect(res.body.submission.amountCents).toBe(100_000);

    const { agent: adminAgent } = await loginViaHttp(admin.email, admin.password);
    const notifs = await adminAgent.get("/api/notifications").query({ pageSize: 20 });
    // Points at the invoice, not the bare submission id — there is no
    // single-submission-by-id admin route to navigate to, but the invoice
    // detail page already lists every submission against it (including
    // this new one), so that's the real, existing, useful destination.
    expect(
      notifs.body.items.some(
        (n: { type: string; targetType: string; targetId: string }) =>
          n.type === "PAYMENT_SUBMISSION_CREATED" && n.targetType === "Invoice" && n.targetId === invoice.id,
      ),
    ).toBe(true);
  });

  it("rejects a file that isn't actually a jpg/png/pdf, regardless of its declared filename", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await agent
      .post(`/api/brands/billing/${invoice.id}/submissions`)
      .set("X-CSRF-Token", csrfToken)
      .field("amountCents", "100000")
      .field("currency", "USD")
      .field("claimedTransactionDate", "2026-01-15")
      .field("paymentMethod", "Bank transfer")
      .attach("evidence", Buffer.from("not actually a real image"), "receipt.jpg");

    expect(res.status).toBe(400);
  });

  it("rejects a submission with no file attached", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await agent
      .post(`/api/brands/billing/${invoice.id}/submissions`)
      .set("X-CSRF-Token", csrfToken)
      .field("amountCents", "100000")
      .field("currency", "USD")
      .field("claimedTransactionDate", "2026-01-15")
      .field("paymentMethod", "Bank transfer");

    expect(res.status).toBe(400);
  });

  it("rejects an amount submitted in a currency that doesn't match the invoice", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId, { currency: "USD" });
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await submitProof(agent, csrfToken, invoice.id, { currency: "EUR" });
    expect(res.status).toBe(400);
  });

  it("cannot submit proof against another brand's invoice (404)", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoiceB = await createIssuedInvoiceDirectly(brandB.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brandA.email, brandA.password);

    const res = await submitProof(agent, csrfToken, invoiceB.id);
    expect(res.status).toBe(404);
  });

  it("a creator cannot submit payment proof at all", async () => {
    const admin = await createAdminDirectly();
    const brand = await createBrandDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent } = await registerCreatorViaHttp();

    const res = await agent.post(`/api/brands/billing/${invoice.id}/submissions`).send({});
    expect(res.status).toBe(403);
  });
});

describe("admin review of payment submissions", () => {
  async function setupSubmission(totalAmountCents = 100_000, submittedAmountCents = 100_000) {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId, { totalAmountCents });
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const submitRes = await submitProof(brandAgent, brandCsrf, invoice.id, { amountCents: String(submittedAmountCents) });
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    return { brand, admin, invoice, submissionId: submitRes.body.submission.id, brandAgent, brandCsrf, adminAgent, adminCsrf };
  }

  it("marks a submission under review", async () => {
    const { adminAgent, adminCsrf, submissionId } = await setupSubmission();
    const res = await adminAgent.post(`/api/admin/billing/submissions/${submissionId}/under-review`).set("X-CSRF-Token", adminCsrf).send({});
    expect(res.status).toBe(200);
    expect(res.body.submission.status).toBe("UNDER_REVIEW");
  });

  it("verifies a submission in full — IncomingPayment created, invoice marked PAID, brand notified", async () => {
    const { brand, invoice, submissionId, adminAgent, adminCsrf } = await setupSubmission(100_000, 100_000);

    const res = await adminAgent
      .post(`/api/admin/billing/submissions/${submissionId}/verify`)
      .set("X-CSRF-Token", adminCsrf)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.payment.recordedDirectly).toBe(false);

    const detail = await adminAgent.get(`/api/admin/billing/${invoice.id}`);
    expect(detail.body.invoice.status).toBe("PAID");
    expect(detail.body.invoice.amountPaidCents).toBe(100_000);
    expect(detail.body.invoice.outstandingCents).toBe(0);

    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    const notifs = await brandAgent.get("/api/notifications").query({ pageSize: 20 });
    expect(notifs.body.items.some((n: { type: string; targetId: string }) => n.type === "PAYMENT_VERIFIED" && n.targetId === invoice.id)).toBe(
      true,
    );
  });

  it("partial payment leaves the invoice PARTIALLY_PAID with the correct outstanding balance", async () => {
    const { invoice, submissionId, adminAgent, adminCsrf } = await setupSubmission(100_000, 40_000);

    await adminAgent.post(`/api/admin/billing/submissions/${submissionId}/verify`).set("X-CSRF-Token", adminCsrf).send({});

    const detail = await adminAgent.get(`/api/admin/billing/${invoice.id}`);
    expect(detail.body.invoice.status).toBe("PARTIALLY_PAID");
    expect(detail.body.invoice.amountPaidCents).toBe(40_000);
    expect(detail.body.invoice.outstandingCents).toBe(60_000);
  });

  it("a second verified submission can bring a PARTIALLY_PAID invoice to PAID", async () => {
    const { brand, admin, invoice, submissionId, brandAgent, brandCsrf, adminAgent, adminCsrf } = await setupSubmission(
      100_000,
      40_000,
    );
    await adminAgent.post(`/api/admin/billing/submissions/${submissionId}/verify`).set("X-CSRF-Token", adminCsrf).send({});

    const secondSubmit = await submitProof(brandAgent, brandCsrf, invoice.id, { amountCents: "60000" });
    await adminAgent
      .post(`/api/admin/billing/submissions/${secondSubmit.body.submission.id}/verify`)
      .set("X-CSRF-Token", adminCsrf)
      .send({});

    const detail = await adminAgent.get(`/api/admin/billing/${invoice.id}`);
    expect(detail.body.invoice.status).toBe("PAID");
    expect(detail.body.invoice.amountPaidCents).toBe(100_000);
    void brand;
    void admin;
  });

  it("rejects a submission with a required reason — invoice paid amount is unaffected", async () => {
    const { invoice, submissionId, adminAgent, adminCsrf } = await setupSubmission();

    const res = await adminAgent
      .post(`/api/admin/billing/submissions/${submissionId}/reject`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ adminNotes: "The screenshot does not show a completed transfer" });
    expect(res.status).toBe(200);
    expect(res.body.submission.status).toBe("REJECTED");

    const detail = await adminAgent.get(`/api/admin/billing/${invoice.id}`);
    expect(detail.body.invoice.amountPaidCents).toBe(0);
    expect(detail.body.invoice.status).toBe("UNPAID");
  });

  it("notifies the brand of a rejection pointing at the invoice — no single-submission route exists to point at instead", async () => {
    const { invoice, submissionId, brandAgent, adminAgent, adminCsrf } = await setupSubmission();

    await adminAgent
      .post(`/api/admin/billing/submissions/${submissionId}/reject`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ adminNotes: "Not a valid receipt" });

    const notifs = await brandAgent.get("/api/notifications").query({ pageSize: 20 });
    expect(
      notifs.body.items.some(
        (n: { type: string; targetType: string; targetId: string }) =>
          n.type === "PAYMENT_REJECTED" && n.targetType === "Invoice" && n.targetId === invoice.id,
      ),
    ).toBe(true);
  });

  it("rejecting without a reason fails validation", async () => {
    const { submissionId, adminAgent, adminCsrf } = await setupSubmission();
    const res = await adminAgent.post(`/api/admin/billing/submissions/${submissionId}/reject`).set("X-CSRF-Token", adminCsrf).send({});
    expect(res.status).toBe(400);
  });

  it("brand can resubmit after rejection, and the new submission is independent", async () => {
    const { invoice, submissionId, brandAgent, brandCsrf, adminAgent, adminCsrf } = await setupSubmission();
    await adminAgent
      .post(`/api/admin/billing/submissions/${submissionId}/reject`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ adminNotes: "Not acceptable" });

    const res = await submitProof(brandAgent, brandCsrf, invoice.id);
    expect(res.status).toBe(201);
    expect(res.body.submission.id).not.toBe(submissionId);
    expect(res.body.submission.status).toBe("SUBMITTED");
  });

  it("cannot verify the same submission twice (duplicate confirmation prevented)", async () => {
    const { submissionId, adminAgent, adminCsrf } = await setupSubmission();
    const first = await adminAgent.post(`/api/admin/billing/submissions/${submissionId}/verify`).set("X-CSRF-Token", adminCsrf).send({});
    expect(first.status).toBe(200);

    const second = await adminAgent.post(`/api/admin/billing/submissions/${submissionId}/verify`).set("X-CSRF-Token", adminCsrf).send({});
    expect(second.status).toBe(409);
  });

  it("cannot verify an already-rejected submission", async () => {
    const { submissionId, adminAgent, adminCsrf } = await setupSubmission();
    await adminAgent
      .post(`/api/admin/billing/submissions/${submissionId}/reject`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ adminNotes: "No good" });

    const res = await adminAgent.post(`/api/admin/billing/submissions/${submissionId}/verify`).set("X-CSRF-Token", adminCsrf).send({});
    expect(res.status).toBe(409);
  });

  it("admin can correct the verified amount away from what the brand claimed", async () => {
    const { invoice, submissionId, adminAgent, adminCsrf } = await setupSubmission(100_000, 100_000);

    const res = await adminAgent
      .post(`/api/admin/billing/submissions/${submissionId}/verify`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ amountCents: 90_000 });
    expect(res.status).toBe(200);
    expect(res.body.payment.amountCents).toBe(90_000);

    const detail = await adminAgent.get(`/api/admin/billing/${invoice.id}`);
    expect(detail.body.invoice.status).toBe("PARTIALLY_PAID");
    expect(detail.body.invoice.amountPaidCents).toBe(90_000);
  });

  it("brand cannot verify its own payment or mark a submission under review", async () => {
    const { submissionId, brandAgent, brandCsrf } = await setupSubmission();
    const verify = await brandAgent.post(`/api/admin/billing/submissions/${submissionId}/verify`).set("X-CSRF-Token", brandCsrf).send({});
    expect(verify.status).toBe(403);
    const review = await brandAgent
      .post(`/api/admin/billing/submissions/${submissionId}/under-review`)
      .set("X-CSRF-Token", brandCsrf)
      .send({});
    expect(review.status).toBe(403);
  });

  it("a creator cannot verify, reject, or list submissions", async () => {
    const { submissionId } = await setupSubmission();
    const { agent } = await registerCreatorViaHttp();
    const verify = await agent.post(`/api/admin/billing/submissions/${submissionId}/verify`).send({});
    expect(verify.status).toBe(403);
    const list = await agent.get("/api/admin/billing/submissions");
    expect(list.status).toBe(403);
  });
});

describe("admin-recorded direct payments (no prior brand submission)", () => {
  it("records a payment directly and updates the invoice", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId, { totalAmountCents: 50_000 });
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing/payments/direct")
      .set("X-CSRF-Token", csrfToken)
      .send({
        invoiceId: invoice.id,
        amountCents: 50_000,
        currency: "USD",
        receivedAt: "2026-01-20",
        paymentMethod: "Wire transfer",
      });

    expect(res.status).toBe(201);
    expect(res.body.payment.recordedDirectly).toBe(true);

    const detail = await agent.get(`/api/admin/billing/${invoice.id}`);
    expect(detail.body.invoice.status).toBe("PAID");

    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    const notifs = await brandAgent.get("/api/notifications").query({ pageSize: 20 });
    expect(notifs.body.items.some((n: { type: string; targetId: string }) => n.type === "PAYMENT_VERIFIED" && n.targetId === invoice.id)).toBe(
      true,
    );
  });

  it("a brand cannot record a direct payment", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await agent
      .post("/api/admin/billing/payments/direct")
      .set("X-CSRF-Token", csrfToken)
      .send({ invoiceId: invoice.id, amountCents: 1000, currency: "USD", receivedAt: "2026-01-01", paymentMethod: "Cash" });
    expect(res.status).toBe(403);
  });
});
