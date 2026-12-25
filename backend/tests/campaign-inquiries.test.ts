import { describe, expect, it } from "vitest";
import {
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";
import { prisma } from "../src/db/prisma.js";

const VALID_PAYLOAD = {
  contactName: "Jordan Lee",
  email: "jordan@example.com",
  companyName: "Nexora Protocol",
  website: "https://nexora.xyz",
  objective: "Grow mainnet liquidity ahead of our token launch",
  budgetRange: "$5,000 – $15,000",
  details: "Need creators covering DeFi and NFT audiences for a two-week push.",
};

async function submitInquiry(overrides: Record<string, unknown> = {}) {
  const { agent, csrfToken } = await makeAgent();
  return agent
    .post("/api/campaign-inquiries")
    .set("X-CSRF-Token", csrfToken)
    .send({ ...VALID_PAYLOAD, ...overrides });
}

async function adminAgent() {
  const admin = await createAdminDirectly();
  const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
  return { agent, csrfToken, admin };
}

describe("POST /api/campaign-inquiries: public submission", () => {
  it("a valid submission creates a record and succeeds without any login", async () => {
    const res = await submitInquiry();

    expect(res.status).toBe(201);
    const stored = await prisma.campaignInquiry.findUnique({ where: { id: res.body.inquiry.id } });
    expect(stored).not.toBeNull();
    expect(stored!.contactName).toBe("Jordan Lee");
    expect(stored!.status).toBe("NEW");
  });

  it("the response contains only the approved minimal fields — never the submitted content", async () => {
    const res = await submitInquiry();

    expect(Object.keys(res.body.inquiry).sort()).toEqual(["createdAt", "id"]);
    expect(res.body.inquiry).not.toHaveProperty("contactName");
    expect(res.body.inquiry).not.toHaveProperty("email");
    expect(res.body.inquiry).not.toHaveProperty("status");
    expect(res.body.inquiry).not.toHaveProperty("adminNotes");
  });

  it("omitting the optional website field succeeds", async () => {
    const res = await submitInquiry({ website: undefined });

    expect(res.status).toBe(201);
    const stored = await prisma.campaignInquiry.findUnique({ where: { id: res.body.inquiry.id } });
    expect(stored!.website).toBeNull();
  });

  it("omitting the optional budgetRange field succeeds", async () => {
    const res = await submitInquiry({ budgetRange: undefined });

    expect(res.status).toBe(201);
    const stored = await prisma.campaignInquiry.findUnique({ where: { id: res.body.inquiry.id } });
    expect(stored!.budgetRange).toBeNull();
  });

  it("an empty-string website is treated the same as omitted, not as an invalid URL", async () => {
    const res = await submitInquiry({ website: "" });

    expect(res.status).toBe(201);
    const stored = await prisma.campaignInquiry.findUnique({ where: { id: res.body.inquiry.id } });
    expect(stored!.website).toBeNull();
  });

  it.each(["contactName", "email", "companyName", "objective", "details"])(
    "rejects a submission missing the required field %s",
    async (field) => {
      const res = await submitInquiry({ [field]: undefined });
      expect(res.status).toBe(400);
    },
  );

  it("rejects an invalid email address", async () => {
    const res = await submitInquiry({ email: "not-an-email" });
    expect(res.status).toBe(400);
  });

  it("rejects an invalid website URL when one is supplied", async () => {
    const res = await submitInquiry({ website: "not a url" });
    expect(res.status).toBe(400);
  });

  it("rejects a budgetRange outside the approved predefined choices", async () => {
    const res = await submitInquiry({ budgetRange: "$1,000,000+" });
    expect(res.status).toBe(400);
  });

  it("rejects oversized text fields rather than silently truncating them", async () => {
    const res = await submitInquiry({ contactName: "A".repeat(500), details: "B".repeat(5000) });
    expect(res.status).toBe(400);
  });

  it("trims whitespace and normalizes email casing before storing", async () => {
    const res = await submitInquiry({
      contactName: "  Jordan Lee  ",
      email: "  Jordan@EXAMPLE.com  ",
      companyName: "  Nexora Protocol  ",
    });

    expect(res.status).toBe(201);
    const stored = await prisma.campaignInquiry.findUnique({ where: { id: res.body.inquiry.id } });
    expect(stored!.contactName).toBe("Jordan Lee");
    expect(stored!.email).toBe("jordan@example.com");
    expect(stored!.companyName).toBe("Nexora Protocol");
  });

  it("writes a CAMPAIGN_INQUIRY_SUBMITTED audit record with no actor and the new inquiry's id", async () => {
    const res = await submitInquiry();

    const log = await prisma.auditLog.findFirst({
      where: { action: "CAMPAIGN_INQUIRY_SUBMITTED", targetId: res.body.inquiry.id },
    });
    expect(log).not.toBeNull();
    expect(log!.actorUserId).toBeNull();
    expect(log!.targetType).toBe("CampaignInquiry");
  });

  it("never creates a User, BrandProfile, or Campaign as a side effect", async () => {
    const usersBefore = await prisma.user.count();
    const brandsBefore = await prisma.brandProfile.count();
    const campaignsBefore = await prisma.campaign.count();

    await submitInquiry();

    expect(await prisma.user.count()).toBe(usersBefore);
    expect(await prisma.brandProfile.count()).toBe(brandsBefore);
    expect(await prisma.campaign.count()).toBe(campaignsBefore);
  });

  it("a populated honeypot field never creates a record, and never reveals the anti-spam check", async () => {
    const before = await prisma.campaignInquiry.count();

    const res = await submitInquiry({ honeypot: "I am a bot" });

    expect(res.status).toBe(400);
    expect(await prisma.campaignInquiry.count()).toBe(before);
    expect(JSON.stringify(res.body).toLowerCase()).not.toContain("honeypot");
    expect(JSON.stringify(res.body).toLowerCase()).not.toContain("spam");
  });

  it("an empty honeypot field (the real-visitor case) does not block submission", async () => {
    const res = await submitInquiry({ honeypot: "" });
    expect(res.status).toBe(201);
  });
});

describe("GET /api/admin/campaign-inquiries: listing", () => {
  it("returns a paginated list, newest first", async () => {
    const { agent } = await adminAgent();
    const first = await submitInquiry({ companyName: "Alpha Co" });
    const second = await submitInquiry({ companyName: "Beta Co" });

    const res = await agent.get("/api/admin/campaign-inquiries");

    expect(res.status).toBe(200);
    expect(res.body.items.map((i: { id: string }) => i.id)).toEqual([second.body.inquiry.id, first.body.inquiry.id]);
    expect(res.body).toMatchObject({ page: 1, pageSize: 20 });
    expect(res.body.total).toBeGreaterThanOrEqual(2);
  });

  it("filters by status", async () => {
    const { agent, csrfToken } = await adminAgent();
    const submitted = await submitInquiry();
    await agent
      .post(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "CONTACTED" });

    const newOnly = await agent.get("/api/admin/campaign-inquiries").query({ status: "NEW" });
    const contactedOnly = await agent.get("/api/admin/campaign-inquiries").query({ status: "CONTACTED" });

    expect(newOnly.body.items.some((i: { id: string }) => i.id === submitted.body.inquiry.id)).toBe(false);
    expect(contactedOnly.body.items.some((i: { id: string }) => i.id === submitted.body.inquiry.id)).toBe(true);
  });

  it("searches across contactName, email, and companyName", async () => {
    const { agent } = await adminAgent();
    const target = await submitInquiry({ companyName: "Searchable Unique Co" });

    const res = await agent.get("/api/admin/campaign-inquiries").query({ search: "Searchable Unique" });

    expect(res.body.items.map((i: { id: string }) => i.id)).toContain(target.body.inquiry.id);
  });

  it("flags isPossibleDuplicate when two inquiries share the same email, even across different companies", async () => {
    const { agent } = await adminAgent();
    const sharedEmail = `duplicate-check-${Date.now()}@example.com`;
    const first = await submitInquiry({ email: sharedEmail, companyName: "First Co" });
    const second = await submitInquiry({ email: sharedEmail, companyName: "Totally Different Co" });

    const res = await agent.get("/api/admin/campaign-inquiries");

    const firstItem = res.body.items.find((i: { id: string }) => i.id === first.body.inquiry.id);
    const secondItem = res.body.items.find((i: { id: string }) => i.id === second.body.inquiry.id);
    expect(firstItem.isPossibleDuplicate).toBe(true);
    expect(secondItem.isPossibleDuplicate).toBe(true);
  });

  it("does not flag isPossibleDuplicate for an inquiry with a unique email, even if the company name matches another", async () => {
    const { agent } = await adminAgent();
    const unique = await submitInquiry({
      email: `unique-${Date.now()}@example.com`,
      companyName: "Shared Company Name",
    });
    await submitInquiry({
      email: `different-${Date.now()}@example.com`,
      companyName: "Shared Company Name",
    });

    const res = await agent.get("/api/admin/campaign-inquiries");

    const item = res.body.items.find((i: { id: string }) => i.id === unique.body.inquiry.id);
    expect(item.isPossibleDuplicate).toBe(false);
  });

  it("still flags a duplicate even when its sibling is hidden by the current status filter", async () => {
    const { agent, csrfToken } = await adminAgent();
    const sharedEmail = `filtered-duplicate-${Date.now()}@example.com`;
    const first = await submitInquiry({ email: sharedEmail });
    const second = await submitInquiry({ email: sharedEmail });
    await agent
      .post(`/api/admin/campaign-inquiries/${second.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "CLOSED" });

    const res = await agent.get("/api/admin/campaign-inquiries").query({ status: "NEW" });

    const item = res.body.items.find((i: { id: string }) => i.id === first.body.inquiry.id);
    expect(item.isPossibleDuplicate).toBe(true);
  });

  it("retrieves one inquiry's full detail", async () => {
    const { agent } = await adminAgent();
    const submitted = await submitInquiry();

    const res = await agent.get(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}`);

    expect(res.status).toBe(200);
    expect(res.body.inquiry).toMatchObject({
      contactName: VALID_PAYLOAD.contactName,
      email: VALID_PAYLOAD.email,
      companyName: VALID_PAYLOAD.companyName,
      website: VALID_PAYLOAD.website,
      objective: VALID_PAYLOAD.objective,
      budgetRange: VALID_PAYLOAD.budgetRange,
      details: VALID_PAYLOAD.details,
      status: "NEW",
    });
  });

  it("returns 404 for a nonexistent inquiry id", async () => {
    const { agent } = await adminAgent();
    const res = await agent.get("/api/admin/campaign-inquiries/00000000-0000-0000-0000-000000000000");
    expect(res.status).toBe(404);
  });
});

describe("Admin endpoint authorization", () => {
  it("rejects an anonymous (unauthenticated) caller", async () => {
    const { agent } = await makeAgent();
    const res = await agent.get("/api/admin/campaign-inquiries");
    expect(res.status).toBe(401);
  });

  it("rejects a Creator session", async () => {
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/admin/campaign-inquiries");
    expect(res.status).toBe(403);
  });

  it("rejects a Brand session", async () => {
    const brand = await createBrandDirectly();
    const { agent } = await loginViaHttp(brand.email, brand.password);
    const res = await agent.get("/api/admin/campaign-inquiries");
    expect(res.status).toBe(403);
  });

  it("allows an Admin session", async () => {
    const { agent } = await adminAgent();
    const res = await agent.get("/api/admin/campaign-inquiries");
    expect(res.status).toBe(200);
  });
});

describe("POST /api/admin/campaign-inquiries/:id/status", () => {
  it("updates the status and records the reviewer from the session, not the request body", async () => {
    const { agent, csrfToken, admin } = await adminAgent();
    const submitted = await submitInquiry();

    const res = await agent
      .post(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "REVIEWING", reviewedByUserId: "attacker-controlled-id" });

    expect(res.status).toBe(200);
    expect(res.body.inquiry.status).toBe("REVIEWING");
    expect(res.body.inquiry.reviewedByUserId).toBe(admin.userId);
    expect(res.body.inquiry.reviewedByUserId).not.toBe("attacker-controlled-id");
    expect(res.body.inquiry.reviewedAt).not.toBeNull();
    // Same shape as the detail GET — a caller never has to special-case a
    // missing `reviewedBy` depending on which endpoint it came from.
    expect(res.body.inquiry.reviewedBy).toMatchObject({ id: admin.userId, email: admin.email });
  });

  it("adds admin notes alongside a status change", async () => {
    const { agent, csrfToken } = await adminAgent();
    const submitted = await submitInquiry();

    const res = await agent
      .post(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "CONTACTED", adminNotes: "Called, left a voicemail." });

    expect(res.status).toBe(200);
    expect(res.body.inquiry.adminNotes).toBe("Called, left a voicemail.");
  });

  it("notes can be updated on a later status change", async () => {
    const { agent, csrfToken } = await adminAgent();
    const submitted = await submitInquiry();

    await agent
      .post(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "CONTACTED", adminNotes: "First note" });
    const res = await agent
      .post(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "ACCEPTED", adminNotes: "Second note" });

    expect(res.body.inquiry.adminNotes).toBe("Second note");
  });

  it("rejects an invalid status value", async () => {
    const { agent, csrfToken } = await adminAgent();
    const submitted = await submitInquiry();

    const res = await agent
      .post(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "NOT_A_REAL_STATUS" });

    expect(res.status).toBe(400);
  });

  it("rejects oversized admin notes", async () => {
    const { agent, csrfToken } = await adminAgent();
    const submitted = await submitInquiry();

    const res = await agent
      .post(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "REVIEWING", adminNotes: "N".repeat(5000) });

    expect(res.status).toBe(400);
  });

  it("writes a CAMPAIGN_INQUIRY_STATUS_CHANGED audit record with the from/to status, not the inquiry's contact content", async () => {
    const { agent, csrfToken, admin } = await adminAgent();
    const submitted = await submitInquiry();

    await agent
      .post(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "DECLINED" });

    const log = await prisma.auditLog.findFirst({
      where: { action: "CAMPAIGN_INQUIRY_STATUS_CHANGED", targetId: submitted.body.inquiry.id },
    });
    expect(log).not.toBeNull();
    expect(log!.actorUserId).toBe(admin.userId);
    expect(log!.metadata).toMatchObject({ fromStatus: "NEW", toStatus: "DECLINED" });
    expect(JSON.stringify(log!.metadata ?? {})).not.toContain(VALID_PAYLOAD.contactName);
  });
});

describe("Isolation: public callers cannot read or manage inquiries", () => {
  it("a public (unauthenticated) caller cannot list inquiries", async () => {
    const { agent } = await makeAgent();
    const res = await agent.get("/api/admin/campaign-inquiries");
    expect(res.status).toBe(401);
  });

  it("a public (unauthenticated) caller cannot retrieve a specific inquiry by id", async () => {
    const { agent: publicAgent } = await makeAgent();
    const submitted = await submitInquiry();

    const res = await publicAgent.get(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}`);
    expect(res.status).toBe(401);
  });

  it("a public (unauthenticated) caller cannot change an inquiry's status", async () => {
    const { agent: publicAgent, csrfToken } = await makeAgent();
    const submitted = await submitInquiry();

    const res = await publicAgent
      .post(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "ACCEPTED" });
    expect(res.status).toBe(401);

    const stillNew = await prisma.campaignInquiry.findUnique({ where: { id: submitted.body.inquiry.id } });
    expect(stillNew!.status).toBe("NEW");
  });

  it("the public submission response never includes adminNotes or reviewer details, even after an admin has reviewed it", async () => {
    const { agent: adminClient, csrfToken } = await adminAgent();
    const submitted = await submitInquiry();
    await adminClient
      .post(`/api/admin/campaign-inquiries/${submitted.body.inquiry.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "REVIEWING", adminNotes: "Internal only" });

    const secondSubmission = await submitInquiry({ companyName: "Different Co" });

    expect(JSON.stringify(secondSubmission.body)).not.toContain("Internal only");
    expect(secondSubmission.body.inquiry).not.toHaveProperty("adminNotes");
    expect(secondSubmission.body.inquiry).not.toHaveProperty("reviewedByUserId");
  });
});
