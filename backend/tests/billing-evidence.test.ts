import { describe, expect, it } from "vitest";
import { createAdminDirectly, createBrandDirectly, loginViaHttp, registerCreatorViaHttp } from "./helpers.js";
import { createIssuedInvoiceDirectly, INVALID_FILE_BUFFER, VALID_JPEG_BUFFER, VALID_PDF_BUFFER } from "./billing-helpers.js";

async function submitProof(
  agent: Awaited<ReturnType<typeof loginViaHttp>>["agent"],
  csrfToken: string,
  invoiceId: string,
  fileBuffer: Buffer = VALID_JPEG_BUFFER,
  filename = "receipt.jpg",
) {
  return agent
    .post(`/api/brands/billing/${invoiceId}/submissions`)
    .set("X-CSRF-Token", csrfToken)
    .field("amountCents", "100000")
    .field("currency", "USD")
    .field("claimedTransactionDate", "2026-01-15")
    .field("paymentMethod", "Bank transfer")
    .attach("evidence", fileBuffer, filename);
}

describe("secure evidence retrieval", () => {
  it("the owning brand can retrieve its own evidence, with the correct content type", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const submitRes = await submitProof(agent, csrfToken, invoice.id);

    const res = await agent.get(`/api/brands/billing/${invoice.id}/submissions/${submitRes.body.submission.id}/evidence`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/image\/jpeg/);
    expect(res.headers["content-disposition"]).toMatch(/attachment/);
  });

  it("accepts a PDF receipt too", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const submitRes = await submitProof(agent, csrfToken, invoice.id, VALID_PDF_BUFFER, "receipt.pdf");
    expect(submitRes.status).toBe(201);

    const res = await agent.get(`/api/brands/billing/${invoice.id}/submissions/${submitRes.body.submission.id}/evidence`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/pdf/);
  });

  it("admin can retrieve evidence for any submission", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const submitRes = await submitProof(brandAgent, brandCsrf, invoice.id);

    const { agent: adminAgent } = await loginViaHttp(admin.email, admin.password);
    const res = await adminAgent.get(`/api/admin/billing/submissions/${submitRes.body.submission.id}/evidence`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/image\/jpeg/);
  });

  it("another brand cannot retrieve this evidence, even knowing the exact submission id and invoice id", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoiceA = await createIssuedInvoiceDirectly(brandA.brandProfileId, admin.userId);
    const { agent: agentA, csrfToken: csrfA } = await loginViaHttp(brandA.email, brandA.password);
    const submitRes = await submitProof(agentA, csrfA, invoiceA.id);

    const { agent: agentB } = await loginViaHttp(brandB.email, brandB.password);
    const res = await agentB.get(`/api/brands/billing/${invoiceA.id}/submissions/${submitRes.body.submission.id}/evidence`);
    expect(res.status).toBe(404);
  });

  it("another brand cannot retrieve evidence by guessing a different invoiceId in the URL path for their OWN submission id namespace", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoiceA = await createIssuedInvoiceDirectly(brandA.brandProfileId, admin.userId);
    const invoiceB = await createIssuedInvoiceDirectly(brandB.brandProfileId, admin.userId);
    const { agent: agentA, csrfToken: csrfA } = await loginViaHttp(brandA.email, brandA.password);
    const submitRes = await submitProof(agentA, csrfA, invoiceA.id);

    // Brand B tries brandA's submissionId but swaps in their OWN invoiceId in the URL.
    const { agent: agentB } = await loginViaHttp(brandB.email, brandB.password);
    const res = await agentB.get(`/api/brands/billing/${invoiceB.id}/submissions/${submitRes.body.submission.id}/evidence`);
    expect(res.status).toBe(404);
  });

  it("a creator cannot retrieve evidence at all", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const submitRes = await submitProof(brandAgent, brandCsrf, invoice.id);

    const { agent: creatorAgent } = await registerCreatorViaHttp();
    const viaBrandRoute = await creatorAgent.get(
      `/api/brands/billing/${invoice.id}/submissions/${submitRes.body.submission.id}/evidence`,
    );
    expect(viaBrandRoute.status).toBe(403);
    const viaAdminRoute = await creatorAgent.get(`/api/admin/billing/submissions/${submitRes.body.submission.id}/evidence`);
    expect(viaAdminRoute.status).toBe(403);
  });

  it("evidence is preserved and still retrievable after a submission is rejected", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const submitRes = await submitProof(brandAgent, brandCsrf, invoice.id);

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    await adminAgent
      .post(`/api/admin/billing/submissions/${submitRes.body.submission.id}/reject`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ adminNotes: "Not sufficient" });

    const res = await brandAgent.get(`/api/brands/billing/${invoice.id}/submissions/${submitRes.body.submission.id}/evidence`);
    expect(res.status).toBe(200);
  });
});

describe("evidence upload validation", () => {
  it("rejects a file whose actual bytes don't match any allowed type, even with a JPG filename and image/jpeg content-type", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await submitProof(agent, csrfToken, invoice.id, INVALID_FILE_BUFFER, "receipt.jpg");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/unsupported or unrecognized/i);
  });

  it("rejects a file over the 10MB limit with a clean 400, not a server error", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const oversized = Buffer.concat([VALID_JPEG_BUFFER, Buffer.alloc(10 * 1024 * 1024)]);
    const res = await submitProof(agent, csrfToken, invoice.id, oversized, "receipt.jpg");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/too large/i);
  });

  it("never includes the internal storageKey in a submission response", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoice = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const submitRes = await submitProof(agent, csrfToken, invoice.id);
    expect(submitRes.status).toBe(201);
    const serialized = JSON.stringify(submitRes.body);
    expect(serialized).not.toMatch(/storageKey/i);

    const listRes = await agent.get(`/api/brands/billing/${invoice.id}`);
    const listSerialized = JSON.stringify(listRes.body);
    expect(listSerialized).not.toMatch(/storageKey/i);
  });
});
