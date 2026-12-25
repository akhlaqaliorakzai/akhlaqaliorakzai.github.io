import { describe, expect, it } from "vitest";
import { createAdminDirectly, createBrandDirectly, loginViaHttp } from "./helpers.js";

async function createDraft(
  agent: Awaited<ReturnType<typeof loginViaHttp>>["agent"],
  csrfToken: string,
  overrides: Record<string, unknown> = {},
) {
  const res = await agent
    .post("/api/brands/campaigns")
    .set("X-CSRF-Token", csrfToken)
    .send({ title: "Summer Launch", ...overrides });
  return res;
}

describe("brand campaign draft creation", () => {
  it("creates a bare title-only draft (DRAFT status, DRAFT reviewStatus)", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await createDraft(agent, csrfToken);

    expect(res.status).toBe(201);
    expect(res.body.campaign.status).toBe("DRAFT");
    expect(res.body.campaign.reviewStatus).toBe("DRAFT");
    expect(res.body.campaign.brandId).toBe(brand.brandProfileId);
    expect(res.body.campaign.requiresBrandApproval).toBe(false);
  });

  it("accepts explicit null for description/objective (regression — the real BrandCampaignForm always sends these keys as null, not omitted, when empty)", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await agent
      .post("/api/brands/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({ title: "Null Fields Draft", description: null, objective: null });

    expect(res.status).toBe(201);
    expect(res.body.campaign.description).toBeNull();
    expect(res.body.campaign.objective).toBeNull();
  });

  it("ignores any client-supplied brandId, status, or requiresBrandApproval", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brandA.email, brandA.password);

    const res = await createDraft(agent, csrfToken, {
      brandId: brandB.brandProfileId,
      status: "ACTIVE",
      requiresBrandApproval: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.campaign.brandId).toBe(brandA.brandProfileId);
    expect(res.body.campaign.status).toBe("DRAFT");
    expect(res.body.campaign.requiresBrandApproval).toBe(false);
  });

  it("rejects a title that's too short", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await createDraft(agent, csrfToken, { title: "ab" });

    expect(res.status).toBe(400);
  });
});

describe("brand campaign draft editing", () => {
  it("lets a brand edit its own DRAFT campaign", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const created = await createDraft(agent, csrfToken);

    const res = await agent
      .patch(`/api/brands/campaigns/${created.body.campaign.id}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ description: "A full description of the campaign.", objective: "Grow awareness" });

    expect(res.status).toBe(200);
    expect(res.body.campaign.description).toBe("A full description of the campaign.");
    expect(res.body.campaign.objective).toBe("Grow awareness");
  });

  it("cannot edit another brand's draft (404)", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const { agent: agentA, csrfToken: csrfA } = await loginViaHttp(brandA.email, brandA.password);
    const created = await createDraft(agentA, csrfA);

    const { agent: agentB, csrfToken: csrfB } = await loginViaHttp(brandB.email, brandB.password);
    const res = await agentB
      .patch(`/api/brands/campaigns/${created.body.campaign.id}`)
      .set("X-CSRF-Token", csrfB)
      .send({ description: "hijacked" });

    expect(res.status).toBe(404);
  });

  it("cannot set requiresBrandApproval via the edit endpoint (not in the schema, silently stripped)", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const created = await createDraft(agent, csrfToken);

    const res = await agent
      .patch(`/api/brands/campaigns/${created.body.campaign.id}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ requiresBrandApproval: true });

    expect(res.status).toBe(200);
    expect(res.body.campaign.requiresBrandApproval).toBe(false);
  });
});

describe("brand campaign submit for review", () => {
  it("rejects submission when required fields and a deliverable are missing", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const created = await createDraft(agent, csrfToken);

    const res = await agent
      .post(`/api/brands/campaigns/${created.body.campaign.id}/submit`)
      .set("X-CSRF-Token", csrfToken)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/objective/);
    expect(res.body.error).toMatch(/description/);
    expect(res.body.error).toMatch(/target platform/);
    expect(res.body.error).toMatch(/deliverable/);
  });

  it("succeeds once name, objective, description, a platform, and a deliverable are all present", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const created = await createDraft(agent, csrfToken, {
      description: "A full description of the campaign.",
      objective: "Grow awareness",
      targetPlatforms: ["X"],
    });
    const campaignId = created.body.campaign.id;

    await agent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", csrfToken)
      .send({ title: "Post a thread", platform: "X" });

    const res = await agent
      .post(`/api/brands/campaigns/${campaignId}/submit`)
      .set("X-CSRF-Token", csrfToken)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.campaign.reviewStatus).toBe("PENDING_REVIEW");
    expect(res.body.campaign.status).toBe("DRAFT");
  });

  it("cannot edit a campaign while it is PENDING_REVIEW", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const created = await createDraft(agent, csrfToken, {
      description: "A full description of the campaign.",
      objective: "Grow awareness",
      targetPlatforms: ["X"],
    });
    const campaignId = created.body.campaign.id;
    await agent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", csrfToken)
      .send({ title: "Post a thread", platform: "X" });
    await agent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", csrfToken).send({});

    const res = await agent
      .patch(`/api/brands/campaigns/${campaignId}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ title: "New title" });

    expect(res.status).toBe(409);
  });

  it("cannot be submitted twice in a row (already PENDING_REVIEW)", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const created = await createDraft(agent, csrfToken, {
      description: "A full description of the campaign.",
      objective: "Grow awareness",
      targetPlatforms: ["X"],
    });
    const campaignId = created.body.campaign.id;
    await agent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", csrfToken)
      .send({ title: "Post a thread", platform: "X" });
    await agent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", csrfToken).send({});

    const res = await agent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", csrfToken).send({});

    expect(res.status).toBe(409);
  });

  it("cannot submit another brand's campaign (404)", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const { agent: agentA, csrfToken: csrfA } = await loginViaHttp(brandA.email, brandA.password);
    const created = await createDraft(agentA, csrfA, {
      description: "A full description of the campaign.",
      objective: "Grow awareness",
      targetPlatforms: ["X"],
    });

    const { agent: agentB, csrfToken: csrfB } = await loginViaHttp(brandB.email, brandB.password);
    const res = await agentB
      .post(`/api/brands/campaigns/${created.body.campaign.id}/submit`)
      .set("X-CSRF-Token", csrfB)
      .send({});

    expect(res.status).toBe(404);
  });
});

describe("brand campaign withdraw review", () => {
  async function createAndSubmit(agent: Awaited<ReturnType<typeof loginViaHttp>>["agent"], csrfToken: string) {
    const created = await createDraft(agent, csrfToken, {
      description: "A full description of the campaign.",
      objective: "Grow awareness",
      targetPlatforms: ["X"],
    });
    const campaignId = created.body.campaign.id;
    await agent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", csrfToken)
      .send({ title: "Post a thread", platform: "X" });
    await agent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", csrfToken).send({});
    return campaignId;
  }

  it("moves a PENDING_REVIEW campaign back to DRAFT and makes it editable again", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const campaignId = await createAndSubmit(agent, csrfToken);

    const withdrawRes = await agent
      .post(`/api/brands/campaigns/${campaignId}/withdraw`)
      .set("X-CSRF-Token", csrfToken)
      .send({});
    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.campaign.reviewStatus).toBe("DRAFT");

    const editRes = await agent
      .patch(`/api/brands/campaigns/${campaignId}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ title: "Edited after withdrawal" });
    expect(editRes.status).toBe(200);
  });

  it("cannot withdraw a campaign that isn't pending review", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const created = await createDraft(agent, csrfToken);

    const res = await agent
      .post(`/api/brands/campaigns/${created.body.campaign.id}/withdraw`)
      .set("X-CSRF-Token", csrfToken)
      .send({});

    expect(res.status).toBe(409);
  });
});

/** Module-scoped so both this describe block and the activation-guard regression block below can reuse it. */
async function createPendingCampaign() {
  const brand = await createBrandDirectly();
  const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
  const created = await createDraft(agent, csrfToken, {
    description: "A full description of the campaign.",
    objective: "Grow awareness",
    targetPlatforms: ["X"],
  });
  const campaignId = created.body.campaign.id;
  await agent
    .post(`/api/brands/campaigns/${campaignId}/deliverables`)
    .set("X-CSRF-Token", csrfToken)
    .send({ title: "Post a thread", platform: "X" });
  await agent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", csrfToken).send({});
  return { brand, brandAgent: agent, brandCsrf: csrfToken, campaignId };
}

describe("admin review of brand-submitted campaigns", () => {
  it("APPROVE sets reviewStatus APPROVED but does NOT activate the campaign", async () => {
    const { campaignId } = await createPendingCampaign();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post(`/api/admin/campaigns/${campaignId}/review`)
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "APPROVE", comments: "Looks good" });

    expect(res.status).toBe(200);
    expect(res.body.campaign.reviewStatus).toBe("APPROVED");
    expect(res.body.campaign.status).toBe("DRAFT");
  });

  it("Admin can then separately activate the approved campaign via the existing status endpoint", async () => {
    const { campaignId } = await createPendingCampaign();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    await agent.post(`/api/admin/campaigns/${campaignId}/review`).set("X-CSRF-Token", csrfToken).send({ action: "APPROVE" });
    const activateRes = await agent
      .post(`/api/admin/campaigns/${campaignId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "ACTIVE" });

    expect(activateRes.status).toBe(200);
    expect(activateRes.body.campaign.status).toBe("ACTIVE");
  });

  it("REQUEST_CHANGES lets the brand edit and resubmit", async () => {
    const { campaignId, brandAgent, brandCsrf } = await createPendingCampaign();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const reviewRes = await agent
      .post(`/api/admin/campaigns/${campaignId}/review`)
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "REQUEST_CHANGES", comments: "Add more detail to the objective" });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.campaign.reviewStatus).toBe("CHANGES_REQUESTED");

    const editRes = await brandAgent
      .patch(`/api/brands/campaigns/${campaignId}`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ objective: "Grow brand awareness among crypto-native audiences" });
    expect(editRes.status).toBe(200);

    const resubmitRes = await brandAgent
      .post(`/api/brands/campaigns/${campaignId}/submit`)
      .set("X-CSRF-Token", brandCsrf)
      .send({});
    expect(resubmitRes.status).toBe(200);
    expect(resubmitRes.body.campaign.reviewStatus).toBe("PENDING_REVIEW");
  });

  it("REJECT is terminal — brand cannot resubmit or edit afterward", async () => {
    const { campaignId, brandAgent, brandCsrf } = await createPendingCampaign();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const reviewRes = await agent
      .post(`/api/admin/campaigns/${campaignId}/review`)
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "REJECT", comments: "Not a fit right now" });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.campaign.reviewStatus).toBe("REJECTED");

    const editRes = await brandAgent
      .patch(`/api/brands/campaigns/${campaignId}`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Trying to edit after rejection" });
    expect(editRes.status).toBe(409);

    const resubmitRes = await brandAgent
      .post(`/api/brands/campaigns/${campaignId}/submit`)
      .set("X-CSRF-Token", brandCsrf)
      .send({});
    expect(resubmitRes.status).toBe(409);
  });

  it("cannot review a campaign that is still a DRAFT (never submitted)", async () => {
    const brand = await createBrandDirectly();
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const created = await createDraft(brandAgent, brandCsrf);

    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post(`/api/admin/campaigns/${created.body.campaign.id}/review`)
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "APPROVE" });

    expect(res.status).toBe(409);
  });

  it("a brand cannot call the admin review endpoint (403)", async () => {
    const { campaignId, brandAgent, brandCsrf } = await createPendingCampaign();

    const res = await brandAgent
      .post(`/api/admin/campaigns/${campaignId}/review`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ action: "APPROVE" });

    expect(res.status).toBe(403);
  });

  it("review history is visible to Admin and to the owning brand", async () => {
    const { campaignId, brandAgent } = await createPendingCampaign();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const COMMENT = "Please tighten the objective statement";
    await agent
      .post(`/api/admin/campaigns/${campaignId}/review`)
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "REQUEST_CHANGES", comments: COMMENT });

    const adminDetail = await agent.get(`/api/admin/campaigns/${campaignId}`);
    expect(adminDetail.body.reviews.some((r: { comments: string | null }) => r.comments === COMMENT)).toBe(true);

    const brandDetail = await brandAgent.get(`/api/brands/campaigns/${campaignId}`);
    expect(brandDetail.body.reviews.some((r: { comments: string | null }) => r.comments === COMMENT)).toBe(true);
  });
});

/**
 * E2E Task 4, Defect A — campaign activation must respect Admin review for
 * brand-authored campaigns. `changeCampaignStatus` (campaigns.service.ts)
 * previously validated only the CampaignStatus state machine, never
 * `reviewStatus` — so a brand-authored campaign could be activated via
 * POST /:id/status without ever passing Admin review. Admin-created
 * campaigns (reviewStatus: null) are unaffected by the fix.
 */
describe("campaign activation respects review status (E2E Task 4, Defect A)", () => {
  async function activate(agent: Awaited<ReturnType<typeof loginViaHttp>>["agent"], csrfToken: string, campaignId: string) {
    return agent.post(`/api/admin/campaigns/${campaignId}/status`).set("X-CSRF-Token", csrfToken).send({ status: "ACTIVE" });
  }

  it("a brand-created campaign with PENDING_REVIEW cannot be activated", async () => {
    const { campaignId } = await createPendingCampaign();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await activate(agent, csrfToken, campaignId);
    expect(res.status).toBe(409);

    const detail = await agent.get(`/api/admin/campaigns/${campaignId}`);
    expect(detail.body.campaign.status).toBe("DRAFT");
    expect(detail.body.campaign.reviewStatus).toBe("PENDING_REVIEW");
  });

  it("a brand-created campaign with REJECTED review cannot be activated", async () => {
    const { campaignId } = await createPendingCampaign();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    await agent.post(`/api/admin/campaigns/${campaignId}/review`).set("X-CSRF-Token", csrfToken).send({ action: "REJECT" });

    const res = await activate(agent, csrfToken, campaignId);
    expect(res.status).toBe(409);

    const detail = await agent.get(`/api/admin/campaigns/${campaignId}`);
    expect(detail.body.campaign.status).toBe("DRAFT"); // unchanged by the failed activation
    expect(detail.body.campaign.reviewStatus).toBe("REJECTED");
  });

  it("a brand-created campaign with CHANGES_REQUESTED review cannot be activated", async () => {
    const { campaignId } = await createPendingCampaign();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    await agent
      .post(`/api/admin/campaigns/${campaignId}/review`)
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "REQUEST_CHANGES" });

    const res = await activate(agent, csrfToken, campaignId);
    expect(res.status).toBe(409);
  });

  it("a brand-created campaign with APPROVED review CAN be activated", async () => {
    const { campaignId } = await createPendingCampaign();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    await agent.post(`/api/admin/campaigns/${campaignId}/review`).set("X-CSRF-Token", csrfToken).send({ action: "APPROVE" });

    const res = await activate(agent, csrfToken, campaignId);
    expect(res.status).toBe(200);
    expect(res.body.campaign.status).toBe("ACTIVE");
    expect(res.body.campaign.reviewStatus).toBe("APPROVED");
  });

  it("an admin-created campaign (reviewStatus: null) retains its existing, unrestricted activation behavior", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const created = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, title: "Admin Campaign", description: "desc desc desc", objective: "Grow awareness" });
    expect(created.body.campaign.reviewStatus).toBeNull();

    const res = await activate(agent, csrfToken, created.body.campaign.id);
    expect(res.status).toBe(200);
    expect(res.body.campaign.status).toBe("ACTIVE");
  });

  it("an invalid CampaignStatus transition is still rejected independently of the review-status check", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const created = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, title: "Admin Campaign", description: "desc desc desc", objective: "Grow awareness" });

    // DRAFT -> COMPLETED is not a valid CampaignStatus transition at all —
    // must fail before the review-status check is even reached.
    const res = await agent
      .post(`/api/admin/campaigns/${created.body.campaign.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "COMPLETED" });
    expect(res.status).toBe(409);
  });

  it("a failed activation attempt leaves both status and reviewStatus completely unchanged", async () => {
    const { campaignId } = await createPendingCampaign();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const before = await agent.get(`/api/admin/campaigns/${campaignId}`);
    const failedActivate = await activate(agent, csrfToken, campaignId);
    expect(failedActivate.status).toBe(409);

    const after = await agent.get(`/api/admin/campaigns/${campaignId}`);
    expect(after.body.campaign.status).toBe(before.body.campaign.status);
    expect(after.body.campaign.reviewStatus).toBe(before.body.campaign.reviewStatus);
    expect(after.body.campaign.updatedAt).toBe(before.body.campaign.updatedAt);
  });
});

describe("brand draft deliverables", () => {
  it("cannot add a deliverable to another brand's campaign", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const { agent: agentA, csrfToken: csrfA } = await loginViaHttp(brandA.email, brandA.password);
    const created = await createDraft(agentA, csrfA);

    const { agent: agentB, csrfToken: csrfB } = await loginViaHttp(brandB.email, brandB.password);
    const res = await agentB
      .post(`/api/brands/campaigns/${created.body.campaign.id}/deliverables`)
      .set("X-CSRF-Token", csrfB)
      .send({ title: "Hijacked deliverable" });

    expect(res.status).toBe(404);
  });

  it("cannot add a deliverable once the campaign is PENDING_REVIEW", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const created = await createDraft(agent, csrfToken, {
      description: "A full description of the campaign.",
      objective: "Grow awareness",
      targetPlatforms: ["X"],
    });
    const campaignId = created.body.campaign.id;
    await agent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", csrfToken)
      .send({ title: "Post a thread", platform: "X" });
    await agent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", csrfToken).send({});

    const res = await agent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", csrfToken)
      .send({ title: "Another one" });

    expect(res.status).toBe(409);
  });
});
