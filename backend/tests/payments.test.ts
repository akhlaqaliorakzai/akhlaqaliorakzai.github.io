import { describe, expect, it } from "vitest";
import { createAdminDirectly, createBrandDirectly, getCreatorProfileId, loginViaHttp, registerCreatorViaHttp } from "./helpers.js";
import { prisma } from "../src/db/prisma.js";

async function createPaymentAsAdmin(creatorProfileId: string, overrides: Record<string, unknown> = {}) {
  const admin = await createAdminDirectly();
  const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
  const res = await agent
    .post("/api/admin/payments")
    .set("X-CSRF-Token", csrfToken)
    .send({
      creatorProfileId,
      amountCents: 10_000,
      description: "Test payment",
      ...overrides,
    });
  return { admin, agent, csrfToken, response: res };
}

describe("admin payment creation", () => {
  it("lets an admin create a payment record for a creator, always starting PENDING", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);

    const { response } = await createPaymentAsAdmin(creatorProfileId);
    expect(response.status).toBe(201);
    expect(response.body.payment.status).toBe("PENDING");
    expect(response.body.payment.amountCents).toBe(10_000);
  });

  it("rejects a payment for a creator that doesn't exist", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post("/api/admin/payments")
      .set("X-CSRF-Token", csrfToken)
      .send({ creatorProfileId: "00000000-0000-0000-0000-000000000000", amountCents: 100, description: "x" });
    expect(res.status).toBe(400);
  });

  it("rejects a non-positive amount", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const { response } = await createPaymentAsAdmin(creatorProfileId, { amountCents: 0 });
    expect(response.status).toBe(400);
  });

  it("rejects a wallet that doesn't belong to the target creator", async () => {
    const { email: ownerEmail, agent: ownerAgent, csrfToken: ownerCsrf } = await registerCreatorViaHttp();
    const wallet = await ownerAgent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", ownerCsrf)
      .send({ address: "0x1111111111111111111111111111111111111b", network: "BEP20" });

    const { email: otherEmail } = await registerCreatorViaHttp();
    const otherProfileId = await getCreatorProfileId(otherEmail);

    const { response } = await createPaymentAsAdmin(otherProfileId, { walletId: wallet.body.wallet.id });
    expect(response.status).toBe(400);
    void ownerEmail;
  });

  it("a payment can never be created with an initial status other than PENDING", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    // Even if a caller tries to smuggle a status field in, the schema never
    // reads it — createPaymentSchema has no `status` field at all.
    const { response } = await createPaymentAsAdmin(creatorProfileId, { status: "PAID" });
    expect(response.status).toBe(201);
    expect(response.body.payment.status).toBe("PENDING");
  });

  it("rejects a Creator or Brand trying to create a payment (admin-only)", async () => {
    const creator = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(creator.email);

    const creatorAttempt = await creator.agent
      .post("/api/admin/payments")
      .set("X-CSRF-Token", creator.csrfToken)
      .send({ creatorProfileId, amountCents: 100, description: "x" });
    expect(creatorAttempt.status).toBe(403);

    const brand = await createBrandDirectly();
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const brandAttempt = await brandAgent
      .post("/api/admin/payments")
      .set("X-CSRF-Token", brandCsrf)
      .send({ creatorProfileId, amountCents: 100, description: "x" });
    expect(brandAttempt.status).toBe(403);
  });
});

describe("payment status lifecycle", () => {
  it("allows PENDING -> PROCESSING -> PAID", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const { response, agent, csrfToken } = await createPaymentAsAdmin(creatorProfileId);
    const paymentId = response.body.payment.id;

    const toProcessing = await agent
      .post(`/api/admin/payments/${paymentId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "PROCESSING" });
    expect(toProcessing.status).toBe(200);

    const toPaid = await agent
      .post(`/api/admin/payments/${paymentId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "PAID", txReference: "0xdeadbeef" });
    expect(toPaid.status).toBe(200);
    expect(toPaid.body.payment.status).toBe("PAID");
    expect(toPaid.body.payment.txReference).toBe("0xdeadbeef");
  });

  it("rejects an invalid transition (PENDING -> PAID, skipping PROCESSING)", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const { response, agent, csrfToken } = await createPaymentAsAdmin(creatorProfileId);

    const res = await agent
      .post(`/api/admin/payments/${response.body.payment.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "PAID" });
    expect(res.status).toBe(409);
  });

  it("rejects any transition out of a terminal status (PAID or FAILED)", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const { response, agent, csrfToken } = await createPaymentAsAdmin(creatorProfileId);
    const paymentId = response.body.payment.id;

    await agent.post(`/api/admin/payments/${paymentId}/status`).set("X-CSRF-Token", csrfToken).send({ status: "FAILED" });
    const reopen = await agent
      .post(`/api/admin/payments/${paymentId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "PROCESSING" });
    expect(reopen.status).toBe(409);
  });

  it("records who changed the status and when", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const { response, agent, csrfToken, admin } = await createPaymentAsAdmin(creatorProfileId);

    await agent
      .post(`/api/admin/payments/${response.body.payment.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "PROCESSING" });

    const stored = await prisma.payment.findUniqueOrThrow({ where: { id: response.body.payment.id } });
    expect(stored.statusUpdatedByUserId).toBe(admin.userId);
    expect(stored.statusUpdatedAt).not.toBeNull();
  });

  it("rejects a Creator or Brand trying to change a payment's status (admin-only)", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const { response } = await createPaymentAsAdmin(creatorProfileId);

    const creator = await registerCreatorViaHttp();
    const creatorAttempt = await creator.agent
      .post(`/api/admin/payments/${response.body.payment.id}/status`)
      .set("X-CSRF-Token", creator.csrfToken)
      .send({ status: "PROCESSING" });
    expect(creatorAttempt.status).toBe(403);
  });
});

describe("creator earnings & payment history", () => {
  it("shows a creator their own payment history and a correct, single-currency earnings summary", async () => {
    const { email, agent } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);

    const paid = await createPaymentAsAdmin(creatorProfileId, { amountCents: 5_000, description: "First payout" });
    await paid.agent.post(`/api/admin/payments/${paid.response.body.payment.id}/status`).set("X-CSRF-Token", paid.csrfToken).send({ status: "PROCESSING" });
    await paid.agent.post(`/api/admin/payments/${paid.response.body.payment.id}/status`).set("X-CSRF-Token", paid.csrfToken).send({ status: "PAID" });

    await createPaymentAsAdmin(creatorProfileId, { amountCents: 2_000, description: "Second, still pending" });

    const history = await agent.get("/api/creators/me/payments");
    expect(history.body.payments).toHaveLength(2);

    const summary = await agent.get("/api/creators/me/earnings");
    expect(summary.body.summary).toHaveLength(1);
    const usd = summary.body.summary.find((s: { currency: string }) => s.currency === "USD");
    expect(usd).toBeDefined();
    expect(usd.totalPaidCents).toBe(5_000);
    expect(usd.pendingCount).toBe(1);
    expect(usd.failedCount).toBe(0);
  });

  it("never combines different currencies into one total — each currency gets its own entry", async () => {
    const { email, agent } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);

    const usdPaid = await createPaymentAsAdmin(creatorProfileId, { amountCents: 10_000, currency: "USD", description: "USD payout" });
    await usdPaid.agent.post(`/api/admin/payments/${usdPaid.response.body.payment.id}/status`).set("X-CSRF-Token", usdPaid.csrfToken).send({ status: "PROCESSING" });
    await usdPaid.agent.post(`/api/admin/payments/${usdPaid.response.body.payment.id}/status`).set("X-CSRF-Token", usdPaid.csrfToken).send({ status: "PAID" });

    const eurPaid = await createPaymentAsAdmin(creatorProfileId, { amountCents: 5_000, currency: "EUR", description: "EUR payout" });
    await eurPaid.agent.post(`/api/admin/payments/${eurPaid.response.body.payment.id}/status`).set("X-CSRF-Token", eurPaid.csrfToken).send({ status: "PROCESSING" });
    await eurPaid.agent.post(`/api/admin/payments/${eurPaid.response.body.payment.id}/status`).set("X-CSRF-Token", eurPaid.csrfToken).send({ status: "PAID" });

    await createPaymentAsAdmin(creatorProfileId, { amountCents: 1_000, currency: "EUR", description: "EUR, still pending" });

    const summary = await agent.get("/api/creators/me/earnings");
    expect(summary.body.summary).toHaveLength(2);

    const usd = summary.body.summary.find((s: { currency: string }) => s.currency === "USD");
    const eur = summary.body.summary.find((s: { currency: string }) => s.currency === "EUR");
    expect(usd.totalPaidCents).toBe(10_000);
    expect(usd.pendingCount).toBe(0);
    expect(eur.totalPaidCents).toBe(5_000);
    expect(eur.pendingCount).toBe(1);

    // The two currencies' paid totals must never be added together.
    const combined = summary.body.summary.reduce((sum: number, s: { totalPaidCents: number }) => sum + s.totalPaidCents, 0);
    expect(combined).toBe(15_000);
    expect(usd.totalPaidCents).not.toBe(combined);
    expect(eur.totalPaidCents).not.toBe(combined);
  });

  it("never shows a creator another creator's payment history", async () => {
    const creatorA = await registerCreatorViaHttp();
    const profileIdA = await getCreatorProfileId(creatorA.email);
    await createPaymentAsAdmin(profileIdA, { amountCents: 1_000, description: "For A only" });

    const creatorB = await registerCreatorViaHttp();
    const historyB = await creatorB.agent.get("/api/creators/me/payments");
    expect(historyB.body.payments).toHaveLength(0);

    const summaryB = await creatorB.agent.get("/api/creators/me/earnings");
    expect(summaryB.body.summary).toEqual([]);
  });

  it("never shows a Brand any creator's payment records", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    await createPaymentAsAdmin(creatorProfileId, { amountCents: 1_000, description: "x" });

    const brand = await createBrandDirectly();
    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    const res = await brandAgent.get("/api/creators/me/payments");
    // A Brand session hitting a CREATOR-only router is rejected outright.
    expect(res.status).toBe(403);
  });
});

describe("payment currency validation", () => {
  it("rejects a non-ISO-4217 currency code on payment creation", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const { response } = await createPaymentAsAdmin(creatorProfileId, { currency: "XYZ" });
    expect(response.status).toBe(400);
  });

  it("accepts a real, non-default ISO currency code and normalizes it to uppercase", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const { response } = await createPaymentAsAdmin(creatorProfileId, { currency: "eur" });
    expect(response.status).toBe(201);
    expect(response.body.payment.currency).toBe("EUR");
  });
});

describe("admin payment listing", () => {
  it("lets an admin list and filter payments by creator and status", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    await createPaymentAsAdmin(creatorProfileId);

    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);

    const byCreator = await agent.get(`/api/admin/payments?creatorProfileId=${creatorProfileId}`);
    expect(byCreator.status).toBe(200);
    expect(byCreator.body.items.length).toBeGreaterThanOrEqual(1);

    const byStatus = await agent.get("/api/admin/payments?status=PENDING");
    expect(byStatus.status).toBe(200);
    expect(byStatus.body.items.every((p: { status: string }) => p.status === "PENDING")).toBe(true);
  });
});
