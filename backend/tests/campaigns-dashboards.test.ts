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
