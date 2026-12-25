import { describe, expect, it } from "vitest";
import {
  createActiveCampaignDirectly,
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  registerCreatorViaHttp,
} from "./helpers.js";

describe("dashboards reflect real database state", () => {
  it("admin dashboard counts active campaigns correctly", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);
    await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);

    const { agent } = await loginViaHttp(admin.email, admin.password);
    const res = await agent.get("/api/admin/campaigns/dashboard");

    expect(res.status).toBe(200);
    expect(res.body.stats.activeCampaigns).toBe(2);
    expect(res.body.stats.totalCampaigns).toBe(2);
  });

  it("creator dashboard reflects their own pending application count, not another creator's", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);

    const { agent: otherAgent, csrfToken: otherCsrf } = await registerCreatorViaHttp();
    await otherAgent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", otherCsrf).send({});

    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/creators/campaigns/dashboard");

    expect(res.status).toBe(200);
    expect(res.body.stats.pendingApplications).toBe(0);
    expect(res.body.stats.availableCampaigns).toBe(1);
  });

  it("'available campaigns' uses the same appliability predicate as Discovery — excludes a campaign this creator already applied to", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);
    await createActiveCampaignDirectly(brand.brandProfileId, admin.userId); // a second, untouched campaign

    const { agent, csrfToken } = await registerCreatorViaHttp();
    const before = await agent.get("/api/creators/campaigns/dashboard");
    expect(before.body.stats.availableCampaigns).toBe(2);

    await agent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfToken).send({});
    const after = await agent.get("/api/creators/campaigns/dashboard");
    expect(after.body.stats.availableCampaigns).toBe(1);
  });

  it("splits pending-review into awaiting-admin vs with-brand, counted independently", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId, { requiresBrandApproval: true });

    const { agent: creatorAgent, csrfToken: creatorCsrf } = await registerCreatorViaHttp();
    const applied = await creatorAgent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", creatorCsrf).send({});

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    await adminAgent
      .post(`/api/admin/campaigns/applications/${applied.body.application.id}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED" });
    const deliverableA = await adminAgent
      .post(`/api/admin/campaigns/${campaign.id}/deliverables`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ title: "Post A", platform: "X" });
    const deliverableB = await adminAgent
      .post(`/api/admin/campaigns/${campaign.id}/deliverables`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ title: "Post B", platform: "X" });

    // One submission left untouched (SUBMITTED, awaiting admin); one forwarded to the brand.
    await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverableA.body.deliverable.id, postUrl: "https://x.com/a", platform: "X" });
    const submittedB = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverableB.body.deliverable.id, postUrl: "https://x.com/b", platform: "X" });
    await adminAgent
      .post(`/api/admin/campaigns/submissions/${submittedB.body.submission.id}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ action: "FORWARD_TO_BRAND" });

    const res = await creatorAgent.get("/api/creators/campaigns/dashboard");
    expect(res.body.stats.awaitingAdminReview).toBe(1);
    expect(res.body.stats.withBrandForReview).toBe(1);
  });

  it("brand dashboard only counts the brand's own campaigns", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const admin = await createAdminDirectly();
    await createActiveCampaignDirectly(brandA.brandProfileId, admin.userId);
    await createActiveCampaignDirectly(brandB.brandProfileId, admin.userId);
    await createActiveCampaignDirectly(brandB.brandProfileId, admin.userId);

    const { agent } = await loginViaHttp(brandA.email, brandA.password);
    const res = await agent.get("/api/brands/campaigns/dashboard");

    expect(res.status).toBe(200);
    expect(res.body.stats.totalCampaigns).toBe(1);
  });

  it("dashboard endpoints require the matching role", async () => {
    const brand = await createBrandDirectly();
    const { agent } = await loginViaHttp(brand.email, brand.password);
    const res = await agent.get("/api/admin/campaigns/dashboard");
    expect(res.status).toBe(403);
  });
});
