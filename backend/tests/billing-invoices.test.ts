import { describe, expect, it } from "vitest";
import {
  createActiveCampaignDirectly,
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  registerCreatorViaHttp,
} from "./helpers.js";
import { createDraftInvoiceDirectly, createIssuedInvoiceDirectly } from "./billing-helpers.js";

describe("admin invoice creation and management", () => {
  it("creates an invoice from line items — totalAmountCents is computed, not trusted from the client", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({
        brandId: brand.brandProfileId,
        currency: "USD",
        lineItems: [
          { description: "Campaign management", quantity: 2, unitAmountCents: 50_000 },
          { description: "Content production", quantity: 1, unitAmountCents: 25_000 },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.invoice.totalAmountCents).toBe(125_000);
    expect(res.body.invoice.status).toBe("DRAFT");
    expect(res.body.invoice.invoiceNumber).toMatch(/^INV-\d{4}-\d{4}$/);
    expect(res.body.invoice.lineItems).toHaveLength(2);
  });

  it("creates a flat-amount invoice with no line items", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, currency: "USD", totalAmountCents: 75_000 });

    expect(res.status).toBe(201);
    expect(res.body.invoice.totalAmountCents).toBe(75_000);
  });

  it("rejects an invoice with neither a total amount nor line items", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent.post("/api/admin/billing").set("X-CSRF-Token", csrfToken).send({ brandId: brand.brandProfileId });

    expect(res.status).toBe(400);
  });

  it("rejects a campaign that doesn't belong to the chosen brand", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaignB = await createActiveCampaignDirectly(brandB.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brandA.brandProfileId, campaignId: campaignB.id, totalAmountCents: 10_000 });

    expect(res.status).toBe(400);
  });

  it("edits a draft invoice's financial terms", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const draft = await createDraftInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .patch(`/api/admin/billing/${draft.id}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ totalAmountCents: 200_000, description: "Updated scope" });

    expect(res.status).toBe(200);
    expect(res.body.invoice.totalAmountCents).toBe(200_000);
  });

  it("refuses to edit an issued invoice's financial terms", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const issued = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .patch(`/api/admin/billing/${issued.id}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ totalAmountCents: 999_999 });

    expect(res.status).toBe(409);
  });

  it("issues a draft invoice (DRAFT -> UNPAID) and notifies the brand", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const draft = await createDraftInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent.post(`/api/admin/billing/${draft.id}/issue`).set("X-CSRF-Token", csrfToken).send({});
    expect(res.status).toBe(200);
    expect(res.body.invoice.status).toBe("UNPAID");
    expect(res.body.invoice.issuedAt).toBeTruthy();

    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    const notifs = await brandAgent.get("/api/notifications").query({ pageSize: 20 });
    expect(notifs.body.items.some((n: { type: string; targetId: string }) => n.type === "INVOICE_ISSUED" && n.targetId === draft.id)).toBe(
      true,
    );
  });

  it("cannot issue an already-issued invoice", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const issued = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent.post(`/api/admin/billing/${issued.id}/issue`).set("X-CSRF-Token", csrfToken).send({});
    expect(res.status).toBe(409);
  });

  it("voids an issued invoice with a reason, and notifies the brand", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const issued = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post(`/api/admin/billing/${issued.id}/void`)
      .set("X-CSRF-Token", csrfToken)
      .send({ reason: "Campaign was cancelled by mutual agreement" });

    expect(res.status).toBe(200);
    expect(res.body.invoice.status).toBe("VOID");
    expect(res.body.invoice.voidReason).toBe("Campaign was cancelled by mutual agreement");

    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    const notifs = await brandAgent.get("/api/notifications").query({ pageSize: 20 });
    expect(notifs.body.items.some((n: { type: string; targetId: string }) => n.type === "INVOICE_VOIDED" && n.targetId === issued.id)).toBe(
      true,
    );
  });

  it("rejects voiding without a reason", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const issued = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent.post(`/api/admin/billing/${issued.id}/void`).set("X-CSRF-Token", csrfToken).send({ reason: "" });
    expect(res.status).toBe(400);
  });

  it("cannot void an already-void invoice", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const issued = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent.post(`/api/admin/billing/${issued.id}/void`).set("X-CSRF-Token", csrfToken).send({ reason: "First void" });

    const res = await agent.post(`/api/admin/billing/${issued.id}/void`).set("X-CSRF-Token", csrfToken).send({ reason: "Second void" });
    expect(res.status).toBe(409);
  });

  it("void-and-reissue: a new invoice can supersede a voided one, but not a still-active one", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const issued = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent.post(`/api/admin/billing/${issued.id}/void`).set("X-CSRF-Token", csrfToken).send({ reason: "Correcting amount" });

    const ok = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 120_000, supersedesInvoiceId: issued.id });
    expect(ok.status).toBe(201);

    const stillActive = await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    const bad = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 1000, supersedesInvoiceId: stillActive.id });
    expect(bad.status).toBe(400);
  });

  it("finance overview reflects real invoice/payment totals", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId, { totalAmountCents: 50_000 });
    const { agent } = await loginViaHttp(admin.email, admin.password);

    const res = await agent.get("/api/admin/billing/overview");
    expect(res.status).toBe(200);
    const usdRow = res.body.stats.byCurrency.find((c: { currency: string }) => c.currency === "USD");
    expect(usdRow.invoicedCents).toBeGreaterThanOrEqual(50_000);
    expect(typeof res.body.stats.overdueInvoiceCount).toBe("number");
    expect(typeof res.body.stats.awaitingVerificationCount).toBe("number");
  });
});

describe("brand invoice isolation", () => {
  it("sees its own issued invoices, never a draft", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    await createIssuedInvoiceDirectly(brand.brandProfileId, admin.userId);
    await createDraftInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent } = await loginViaHttp(brand.email, brand.password);

    const res = await agent.get("/api/brands/billing");
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].status).not.toBe("DRAFT");
  });

  it("cannot see another brand's invoice by id (404)", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const invoiceB = await createIssuedInvoiceDirectly(brandB.brandProfileId, admin.userId);
    const { agent } = await loginViaHttp(brandA.email, brandA.password);

    const res = await agent.get(`/api/brands/billing/${invoiceB.id}`);
    expect(res.status).toBe(404);
  });

  it("cannot see a DRAFT invoice even if it's their own (404)", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const draft = await createDraftInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent } = await loginViaHttp(brand.email, brand.password);

    const res = await agent.get(`/api/brands/billing/${draft.id}`);
    expect(res.status).toBe(404);
  });

  it("another brand's invoices never appear in this brand's list", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const admin = await createAdminDirectly();
    await createIssuedInvoiceDirectly(brandB.brandProfileId, admin.userId);
    const { agent } = await loginViaHttp(brandA.email, brandA.password);

    const res = await agent.get("/api/brands/billing");
    expect(res.body.items).toHaveLength(0);
  });
});

describe("creator access denial", () => {
  it("creator cannot access any admin billing route", async () => {
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/admin/billing/overview");
    expect(res.status).toBe(403);
  });

  it("creator cannot access any brand billing route", async () => {
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/brands/billing");
    expect(res.status).toBe(403);
  });
});

describe("bank instructions", () => {
  it("admin configures per-currency instructions; brand reads only the matching currency", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing/bank-instructions")
      .set("X-CSRF-Token", csrfToken)
      .send({
        currency: "USD",
        bankName: "Test Bank",
        accountTitle: "Creator League Ltd",
        accountNumber: "0001112223",
        bankCountry: "United States",
      });
    expect(res.status).toBe(200);

    const brand = await createBrandDirectly();
    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);

    const usd = await brandAgent.get("/api/brands/billing/bank-instructions/USD");
    expect(usd.body.instructions.bankName).toBe("Test Bank");

    const eur = await brandAgent.get("/api/brands/billing/bank-instructions/EUR");
    expect(eur.body.instructions).toBeNull();
  });

  it("re-saving the same currency updates in place rather than duplicating", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    await agent
      .post("/api/admin/billing/bank-instructions")
      .set("X-CSRF-Token", csrfToken)
      .send({ currency: "GBP", bankName: "First Bank", accountTitle: "Co", accountNumber: "111", bankCountry: "UK" });
    await agent
      .post("/api/admin/billing/bank-instructions")
      .set("X-CSRF-Token", csrfToken)
      .send({ currency: "GBP", bankName: "Updated Bank", accountTitle: "Co", accountNumber: "111", bankCountry: "UK" });

    const list = await agent.get("/api/admin/billing/bank-instructions");
    const gbpRows = list.body.instructions.filter((i: { currency: string }) => i.currency === "GBP");
    expect(gbpRows).toHaveLength(1);
    expect(gbpRows[0].bankName).toBe("Updated Bank");
  });
});

describe("admin invoice creation: date/amount/currency validation", () => {
  // Regression coverage for a bug report where the frontend let a raw
  // DevTools-crafted request through with issueDate=2020-02-02,
  // dueDate=20000-02-02 (a 5-digit year), totalAmountCents=100000,
  // description=";kds" — these tests hit the API directly, bypassing the
  // frontend entirely, exactly like that request did.

  it("rejects a 5-digit year (the exact bug report: dueDate=20000-02-02)", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({
        brandId: brand.brandProfileId,
        currency: "USD",
        totalAmountCents: 100_000,
        issueDate: "2020-02-02",
        dueDate: "20000-02-02",
        description: ";kds",
      });

    expect(res.status).toBe(400);
    expect(res.body.issues?.some((i: { path: string }) => i.path === "dueDate")).toBe(true);

    // Confirm nothing was actually created — a 400 that still wrote a row would be worse than the original bug.
    const list = await agent.get(`/api/admin/billing?brandId=${brand.brandProfileId}`);
    expect(list.body.items).toHaveLength(0);
  });

  it("rejects a 5-digit year in issueDate too, not just dueDate", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 10_000, issueDate: "30000-01-01" });

    expect(res.status).toBe(400);
  });

  it("rejects an impossible calendar date (February 30th) instead of silently rolling it over to March", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 10_000, dueDate: "2020-02-30" });

    expect(res.status).toBe(400);
  });

  it("rejects a non-leap-year February 29th", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 10_000, dueDate: "2021-02-29" });

    expect(res.status).toBe(400);
  });

  it("accepts February 29th on an actual leap year", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 10_000, dueDate: "2024-02-29" });

    expect(res.status).toBe(201);
  });

  it("rejects a malformed date string", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 10_000, issueDate: "not-a-date" });

    expect(res.status).toBe(400);
  });

  it("rejects a non-strict-format date (single-digit month/day) rather than silently reinterpreting it", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 10_000, issueDate: "2020-2-2" });

    expect(res.status).toBe(400);
  });

  it("rejects a due date earlier than the issue date", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({
        brandId: brand.brandProfileId,
        totalAmountCents: 10_000,
        issueDate: "2026-06-15",
        dueDate: "2026-01-01",
      });

    expect(res.status).toBe(400);
  });

  it("accepts a due date equal to the issue date (not strictly after)", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 10_000, issueDate: "2026-06-15", dueDate: "2026-06-15" });

    expect(res.status).toBe(201);
  });

  it("does not arbitrarily prohibit a historical (past) issue date", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 10_000, issueDate: "2015-01-01" });

    expect(res.status).toBe(201);
  });

  it("rejects a zero amount", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent.post("/api/admin/billing").set("X-CSRF-Token", csrfToken).send({ brandId: brand.brandProfileId, totalAmountCents: 0 });

    expect(res.status).toBe(400);
  });

  it("rejects a negative amount", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: -500 });

    expect(res.status).toBe(400);
  });

  it("rejects a non-integer (fractional cents) amount", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 1000.5 });

    expect(res.status).toBe(400);
  });

  it("rejects an unreasonably large amount", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 999_999_999_999 });

    expect(res.status).toBe(400);
  });

  it("rejects a currency that isn't a real ISO 4217 code", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 10_000, currency: "XYZ" });

    expect(res.status).toBe(400);
  });

  it("rejects a currency code of the wrong length", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 10_000, currency: "US" });

    expect(res.status).toBe(400);
  });

  it("rejects an invoice for a brand that doesn't exist", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: "00000000-0000-0000-0000-000000000000", totalAmountCents: 10_000 });

    expect(res.status).toBe(400);
  });

  it("accepts a fully valid invoice with correctly formatted dates, amount, and currency", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({
        brandId: brand.brandProfileId,
        currency: "USD",
        totalAmountCents: 100_000,
        issueDate: "2026-01-01",
        dueDate: "2026-01-31",
        description: "A perfectly ordinary invoice",
      });

    expect(res.status).toBe(201);
    expect(res.body.invoice.issueDate).toContain("2026-01-01");
    expect(res.body.invoice.dueDate).toContain("2026-01-31");
  });

  it("same validation rules apply to PATCH (updateInvoiceSchema), not just POST", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const draft = await createDraftInvoiceDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .patch(`/api/admin/billing/${draft.id}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ dueDate: "20000-02-02" });

    expect(res.status).toBe(400);
  });
});
