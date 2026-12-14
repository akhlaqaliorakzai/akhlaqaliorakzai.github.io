import { describe, expect, it } from "vitest";
import {
  createActiveCampaignDirectly,
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  registerCreatorViaHttp,
} from "./helpers.js";

async function setupForwardedSubmission() {
  const brand = await createBrandDirectly();
  const admin = await createAdminDirectly();
  const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId, {
    requiresBrandApproval: true,
  });

  const { agent: creatorAgent, csrfToken: creatorCsrf } = await registerCreatorViaHttp();
  const applied = await creatorAgent
    .post(`/api/creators/campaigns/${campaign.id}/apply`)
    .set("X-CSRF-Token", creatorCsrf)
    .send({});

  const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
  await adminAgent
    .post(`/api/admin/campaigns/applications/${applied.body.application.id}/decision`)
    .set("X-CSRF-Token", adminCsrf)
    .send({ decision: "ACCEPTED" });

  const deliverable = await adminAgent
    .post(`/api/admin/campaigns/${campaign.id}/deliverables`)
    .set("X-CSRF-Token", adminCsrf)
    .send({ title: "Post a thread", platform: "X" });

  const submitted = await creatorAgent
    .post(`/api/creators/campaigns/${campaign.id}/submissions`)
    .set("X-CSRF-Token", creatorCsrf)
    .send({ deliverableId: deliverable.body.deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

  const forwarded = await adminAgent
    .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
    .set("X-CSRF-Token", adminCsrf)
    .send({ action: "FORWARD_TO_BRAND" });

  return { brand, admin, campaign, submissionId: forwarded.body.submission.id };
}

describe("brand campaign visibility", () => {
  it("sees its own campaigns", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);

    const { agent } = await loginViaHttp(brand.email, brand.password);
    const res = await agent.get("/api/brands/campaigns");

    expect(res.status).toBe(200);
    expect(res.body.items.some((c: { id: string }) => c.id === campaign.id)).toBe(true);
  });

  it("cannot see another brand's campaign by id (404, not 403 — doesn't confirm existence)", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaignB = await createActiveCampaignDirectly(brandB.brandProfileId, admin.userId);

    const { agent } = await loginViaHttp(brandA.email, brandA.password);
    const res = await agent.get(`/api/brands/campaigns/${campaignB.id}`);

    expect(res.status).toBe(404);
  });

  it("another brand's campaigns never appear in this brand's list", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const admin = await createAdminDirectly();
    await createActiveCampaignDirectly(brandB.brandProfileId, admin.userId);

    const { agent } = await loginViaHttp(brandA.email, brandA.password);
    const res = await agent.get("/api/brands/campaigns");

    expect(res.body.items).toHaveLength(0);
  });
});

describe("brand submission review", () => {
  it("approves a submission forwarded to it", async () => {
    const { brand, submissionId } = await setupForwardedSubmission();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await agent
      .post(`/api/brands/campaigns/submissions/${submissionId}/review`)
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "APPROVE" });

    expect(res.status).toBe(200);
    expect(res.body.submission.status).toBe("APPROVED");
  });

  it("cannot review another brand's forwarded submission", async () => {
    const { submissionId } = await setupForwardedSubmission();
    const otherBrand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(otherBrand.email, otherBrand.password);

    const res = await agent
      .post(`/api/brands/campaigns/submissions/${submissionId}/review`)
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "APPROVE" });

    expect(res.status).toBe(404);
  });

  it("cannot review a submission still sitting with admin (SUBMITTED, not forwarded)", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId, {
      requiresBrandApproval: true,
    });
    const { agent: creatorAgent, csrfToken: creatorCsrf } = await registerCreatorViaHttp();
    const applied = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/apply`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({});
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    await adminAgent
      .post(`/api/admin/campaigns/applications/${applied.body.application.id}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED" });
    const deliverable = await adminAgent
      .post(`/api/admin/campaigns/${campaign.id}/deliverables`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ title: "Deliverable" });
    const submitted = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.body.deliverable.id, postUrl: "https://x.com/1", platform: "X" });

    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const res = await brandAgent
      .post(`/api/brands/campaigns/submissions/${submitted.body.submission.id}/review`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ action: "APPROVE" });

    expect(res.status).toBe(409);
  });
});

describe("brand cannot touch admin-only campaign settings", () => {
  it("cannot create a campaign", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const res = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, title: "Test Title", description: "desc desc desc", objective: "Grow awareness" });
    expect(res.status).toBe(403);
  });

  it("cannot change a campaign's status", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await agent
      .post(`/api/admin/campaigns/${campaign.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "PAUSED" });

    expect(res.status).toBe(403);
  });

  it("cannot assign or remove participants", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await agent
      .post(`/api/admin/campaigns/${campaign.id}/participants`)
      .set("X-CSRF-Token", csrfToken)
      .send({ creatorProfileId: "00000000-0000-0000-0000-000000000000" });

    expect(res.status).toBe(403);
  });
});
