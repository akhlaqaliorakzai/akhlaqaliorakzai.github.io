import { test, expect } from "../../fixtures/base.fixture";
import {
  apiContextFor,
  anonymousApiContext,
  getOwnBrandProfile,
  brandCreateDraftCampaign,
  adminCreateInvoice,
  adminIssueInvoice,
  brandSubmitPaymentProof,
  apiGet,
  apiPatch,
  e2eTag,
} from "../../helpers/api";
import { validPdfBuffer } from "../../helpers/files";

test.describe.serial("Brand A <-> Brand B tenant isolation, via direct API requests (E2E Task 3, Phase I)", () => {
  let brandAId: string;
  let brandACampaignId: string;
  let brandAInvoiceId: string;
  let brandAEvidenceSubmissionId: string;

  test.beforeAll(async () => {
    const brandA = await apiContextFor("brandA");
    brandAId = (await getOwnBrandProfile(brandA)).id;
    const campaign = await brandCreateDraftCampaign(brandA, e2eTag("Isolation Campaign A"));
    brandACampaignId = campaign.id;
    await brandA.dispose();

    const admin = await apiContextFor("admin");
    const invoice = await adminCreateInvoice(admin, brandAId, 50_00);
    brandAInvoiceId = invoice.id;
    await adminIssueInvoice(admin, invoice.id);
    await admin.dispose();

    const brandA2 = await apiContextFor("brandA");
    const submit = await brandSubmitPaymentProof(
      brandA2,
      brandAInvoiceId,
      { name: "evidence.pdf", mimeType: "application/pdf", buffer: validPdfBuffer() },
      50_00,
    );
    brandAEvidenceSubmissionId = (submit.body as { submission: { id: string } }).submission.id;
    await brandA2.dispose();
  });

  test("Brand B cannot read Brand A's campaign by direct id substitution — gets a non-disclosing 404", async () => {
    const brandB = await apiContextFor("brandB");
    const { status, body } = await apiGet(brandB, `/api/brands/campaigns/${brandACampaignId}`);
    expect(status).toBe(404);
    expect(JSON.stringify(body)).not.toContain(brandACampaignId);
    await brandB.dispose();
  });

  test("Brand B cannot modify Brand A's campaign via PATCH", async () => {
    const brandB = await apiContextFor("brandB");
    const { status } = await apiPatch(brandB, `/api/brands/campaigns/${brandACampaignId}`, {
      title: "Hijacked by Brand B",
    });
    expect(status).toBe(404);
    await brandB.dispose();

    // Confirm the title was genuinely never touched.
    const brandA = await apiContextFor("brandA");
    const { body } = await apiGet<{ campaign: { title: string } }>(brandA, `/api/brands/campaigns/${brandACampaignId}`);
    expect(body?.campaign.title).not.toBe("Hijacked by Brand B");
    await brandA.dispose();
  });

  test("Brand B cannot view Brand A's invoice/payment-submission state", async () => {
    const brandB = await apiContextFor("brandB");
    const { status } = await apiGet(brandB, `/api/brands/billing/${brandAInvoiceId}`);
    expect(status).toBe(404);
    await brandB.dispose();
  });

  test("Brand B cannot retrieve Brand A's evidence file, even with the exact submission id", async () => {
    const brandB = await apiContextFor("brandB");
    const res = await brandB.get(`/api/brands/billing/${brandAInvoiceId}/submissions/${brandAEvidenceSubmissionId}/evidence`);
    expect(res.status()).toBe(404);
    const text = await res.text();
    expect(text).not.toContain("%PDF"); // no file bytes leaked in the error body
    await brandB.dispose();
  });

  test("Brand A's own records remain fully accessible to Brand A throughout", async () => {
    const brandA = await apiContextFor("brandA");
    const [campaign, invoice] = await Promise.all([
      apiGet(brandA, `/api/brands/campaigns/${brandACampaignId}`),
      apiGet(brandA, `/api/brands/billing/${brandAInvoiceId}`),
    ]);
    expect(campaign.status).toBe(200);
    expect(invoice.status).toBe(200);
    await brandA.dispose();
  });

  test("anonymous (no session at all) is rejected the same way as a wrong-tenant Brand — never a disclosure", async () => {
    const anon = await anonymousApiContext();
    const res = await anon.get(`/api/brands/campaigns/${brandACampaignId}`);
    expect([401, 403]).toContain(res.status());
    await anon.dispose();
  });
});
