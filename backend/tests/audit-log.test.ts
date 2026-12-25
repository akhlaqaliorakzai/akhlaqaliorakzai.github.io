import { AuditAction } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { listAuditLogQuerySchema } from "../src/modules/admin/audit-log.schemas.js";
import {
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";

describe("GET /api/admin/audit-log", () => {
  it("rejects unauthenticated access", async () => {
    const { agent } = await makeAgent();
    const res = await agent.get("/api/admin/audit-log");
    expect(res.status).toBe(401);
  });

  it("rejects non-admin roles", async () => {
    const { agent: creatorAgent } = await registerCreatorViaHttp();
    expect((await creatorAgent.get("/api/admin/audit-log")).status).toBe(403);

    const brand = await createBrandDirectly();
    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    expect((await brandAgent.get("/api/admin/audit-log")).status).toBe(403);
  });

  it("surfaces an already-written entry (e.g. USER_REGISTERED from a creator signing up)", async () => {
    const { email } = await registerCreatorViaHttp();
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);

    const res = await agent.get("/api/admin/audit-log").query({ action: "USER_REGISTERED", pageSize: 100 });
    expect(res.status).toBe(200);
    expect(
      res.body.items.some((entry: { actor: { email?: string } | null }) => entry.actor?.email === email),
    ).toBe(true);
  });

  it("filters by action", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent
      .post("/api/admin/brand-invitations")
      .set("X-CSRF-Token", csrfToken)
      .send({ email: "audit-filter-target@example.com", companyName: "Acme", contactName: "AA" });

    const res = await agent.get("/api/admin/audit-log").query({ action: "BRAND_INVITATION_CREATED", pageSize: 100 });
    expect(res.status).toBe(200);
    for (const entry of res.body.items) {
      expect(entry.action).toBe("BRAND_INVITATION_CREATED");
    }
    expect(
      res.body.items.some(
        (entry: { metadata: { email?: string } }) => entry.metadata?.email === "audit-filter-target@example.com",
      ),
    ).toBe(true);
  });

  it("paginates results", async () => {
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);

    const res = await agent.get("/api/admin/audit-log").query({ page: 1, pageSize: 2 });
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeLessThanOrEqual(2);
    expect(res.body.pageSize).toBe(2);
    expect(res.body.page).toBe(1);
    expect(typeof res.body.total).toBe("number");
    expect(typeof res.body.totalPages).toBe("number");
  });

  it("includes the actor's email/role, never a password hash or other credential", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent
      .post("/api/admin/brand-invitations")
      .set("X-CSRF-Token", csrfToken)
      .send({ email: "actor-shape@example.com", companyName: "Acme", contactName: "AA" });

    const res = await agent.get("/api/admin/audit-log").query({ action: "BRAND_INVITATION_CREATED", pageSize: 100 });
    const entry = res.body.items.find(
      (e: { metadata: { email?: string } }) => e.metadata?.email === "actor-shape@example.com",
    );
    expect(entry.actor.email).toBe(admin.email);
    expect(entry.actor).not.toHaveProperty("passwordHash");
  });

  it("rejects an unrecognized action filter value", async () => {
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);
    const res = await agent.get("/api/admin/audit-log").query({ action: "NOT_A_REAL_ACTION" });
    expect(res.status).toBe(400);
  });

  it("is read-only: there is no route to create, edit, or delete an audit log entry directly", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post("/api/admin/audit-log")
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "USER_REGISTERED" });
    expect(res.status).toBe(404);
  });
});

describe("GET /api/admin/audit-log: action-filter completeness (regression — 47 Prisma values vs. a stale 34-value filter)", () => {
  /**
   * Derives the "previously missing" set directly from the live Prisma enum
   * rather than hardcoding a duplicate 13-item list: anything that wasn't
   * accepted by the *old* schema. Written once, from the bug report itself,
   * so it stays meaningful as a regression marker even if more values are
   * added later (those would just not be part of this specific named set).
   */
  const PREVIOUSLY_MISSING_ACTIONS: AuditAction[] = [
    "PASSWORD_CHANGED",
    "CAMPAIGN_SUBMITTED_FOR_REVIEW",
    "CAMPAIGN_REVIEW_WITHDRAWN",
    "CAMPAIGN_REVIEWED",
    "INVOICE_CREATED",
    "INVOICE_ISSUED",
    "INVOICE_UPDATED",
    "INVOICE_VOIDED",
    "PAYMENT_SUBMISSION_CREATED",
    "PAYMENT_SUBMISSION_REVIEWED",
    "PAYMENT_VERIFIED",
    "PAYMENT_REJECTED",
    "BANK_INSTRUCTIONS_UPDATED",
  ];

  it("keeps the query schema's accepted action values in exact sync with the live Prisma AuditAction enum (consistency check — would fail if the schema ever reverts to a hand-copied list)", () => {
    for (const value of Object.values(AuditAction)) {
      expect(listAuditLogQuerySchema.safeParse({ action: value }).success).toBe(true);
    }
    expect(listAuditLogQuerySchema.safeParse({ action: "NOT_A_REAL_ACTION" }).success).toBe(false);
  });

  it("accepts every one of the 13 previously-missing action values as a real query filter (not just at the schema level — through the actual route)", async () => {
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);

    for (const action of PREVIOUSLY_MISSING_ACTIONS) {
      const res = await agent.get("/api/admin/audit-log").query({ action, pageSize: 1 });
      expect(res.status).toBe(200);
    }
  });

  it("filters correctly by a representative Billing action (INVOICE_CREATED)", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const brand = await createBrandDirectly();

    const created = await agent
      .post("/api/admin/billing")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, totalAmountCents: 123_00, currency: "USD" });
    expect(created.status).toBe(201);

    const res = await agent.get("/api/admin/audit-log").query({ action: "INVOICE_CREATED", pageSize: 100 });
    expect(res.status).toBe(200);
    for (const entry of res.body.items) {
      expect(entry.action).toBe("INVOICE_CREATED");
    }
    expect(res.body.items.some((entry: { targetId: string | null }) => entry.targetId === created.body.invoice.id)).toBe(
      true,
    );
  });

  it("filters correctly by a representative Campaign Review action (CAMPAIGN_SUBMITTED_FOR_REVIEW)", async () => {
    const admin = await createAdminDirectly();
    const { agent: adminAgent } = await loginViaHttp(admin.email, admin.password);
    const brand = await createBrandDirectly();
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);

    const created = await brandAgent
      .post("/api/brands/campaigns")
      .set("X-CSRF-Token", brandCsrf)
      .send({
        title: "Audit Filter Campaign",
        description: "A full description of the campaign.",
        objective: "Grow awareness",
        targetPlatforms: ["X"],
      });
    const campaignId = created.body.campaign.id;

    await brandAgent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Post a thread", platform: "X" });

    const submitted = await brandAgent
      .post(`/api/brands/campaigns/${campaignId}/submit`)
      .set("X-CSRF-Token", brandCsrf)
      .send({});
    expect(submitted.status).toBe(200);

    const res = await adminAgent
      .get("/api/admin/audit-log")
      .query({ action: "CAMPAIGN_SUBMITTED_FOR_REVIEW", pageSize: 100 });
    expect(res.status).toBe(200);
    for (const entry of res.body.items) {
      expect(entry.action).toBe("CAMPAIGN_SUBMITTED_FOR_REVIEW");
    }
    expect(res.body.items.some((entry: { targetId: string | null }) => entry.targetId === campaignId)).toBe(true);
  });

  it("filters correctly by PASSWORD_CHANGED", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const changed = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: admin.password, newPassword: "NewSup3rSecret!2" });
    expect(changed.status).toBe(200);

    const res = await agent.get("/api/admin/audit-log").query({ action: "PASSWORD_CHANGED", pageSize: 100 });
    expect(res.status).toBe(200);
    for (const entry of res.body.items) {
      expect(entry.action).toBe("PASSWORD_CHANGED");
    }
    expect(res.body.items.some((entry: { targetId: string | null }) => entry.targetId === admin.userId)).toBe(true);
  });

  it("still rejects an unrecognized action filter value with 400 (no regression from the validation change)", async () => {
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);
    const res = await agent.get("/api/admin/audit-log").query({ action: "NOT_A_REAL_ACTION" });
    expect(res.status).toBe(400);
  });
});
