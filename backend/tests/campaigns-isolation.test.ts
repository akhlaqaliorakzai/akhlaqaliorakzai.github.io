import { describe, expect, it } from "vitest";
import {
  createActiveCampaignDirectly,
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  registerCreatorViaHttp,
} from "./helpers.js";

describe("cross-creator isolation", () => {
  it("creator A cannot fetch creator B's submission by id", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);

    const { agent: creatorBAgent, csrfToken: creatorBCsrf } = await registerCreatorViaHttp();
    const appliedB = await creatorBAgent
      .post(`/api/creators/campaigns/${campaign.id}/apply`)
      .set("X-CSRF-Token", creatorBCsrf)
      .send({});

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    await adminAgent
      .post(`/api/admin/campaigns/applications/${appliedB.body.application.id}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED" });

    const deliverable = await adminAgent
      .post(`/api/admin/campaigns/${campaign.id}/deliverables`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ title: "Deliverable" });

    const submittedB = await creatorBAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorBCsrf)
      .send({ deliverableId: deliverable.body.deliverable.id, postUrl: "https://x.com/1", platform: "X" });

    const { agent: creatorAAgent } = await registerCreatorViaHttp();
    const res = await creatorAAgent.get(`/api/creators/campaigns/submissions/${submittedB.body.submission.id}`);

    expect(res.status).toBe(404);
  });

  it("creator A's 'my applications' list never includes creator B's applications", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);

    const { agent: creatorBAgent, csrfToken: creatorBCsrf } = await registerCreatorViaHttp();
    await creatorBAgent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", creatorBCsrf).send({});

    const { agent: creatorAAgent } = await registerCreatorViaHttp();
    const res = await creatorAAgent.get("/api/creators/campaigns/applications/mine");

    expect(res.body.applications).toHaveLength(0);
  });

  it("creator A cannot withdraw creator B's application", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);

    const { agent: creatorBAgent, csrfToken: creatorBCsrf } = await registerCreatorViaHttp();
    const appliedB = await creatorBAgent
      .post(`/api/creators/campaigns/${campaign.id}/apply`)
      .set("X-CSRF-Token", creatorBCsrf)
      .send({});

    const { agent: creatorAAgent, csrfToken: creatorACsrf } = await registerCreatorViaHttp();
    const res = await creatorAAgent
      .post(`/api/creators/campaigns/applications/${appliedB.body.application.id}/withdraw`)
      .set("X-CSRF-Token", creatorACsrf);

    expect(res.status).toBe(404);
  });

  it("creator cannot submit to a campaign they have not joined", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    const deliverable = await adminAgent
      .post(`/api/admin/campaigns/${campaign.id}/deliverables`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ title: "Deliverable" });

    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", csrfToken)
      .send({ deliverableId: deliverable.body.deliverable.id, postUrl: "https://x.com/1", platform: "X" });

    expect(res.status).toBe(403);
  });
});

describe("role immutability still holds in campaign-adjacent flows", () => {
  it("a creator applying to a campaign cannot smuggle a role change through the request body", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await registerCreatorViaHttp();

    await agent
      .post(`/api/creators/campaigns/${campaign.id}/apply`)
      .set("X-CSRF-Token", csrfToken)
      .send({ message: "hi", role: "ADMIN" });

    const me = await agent.get("/api/auth/me");
    expect(me.body.user.role).toBe("CREATOR");
  });
});

describe("unauthorized submission state changes", () => {
  it("a creator cannot call the admin review endpoint on their own submission", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const applied = await agent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfToken).send({});

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    await adminAgent
      .post(`/api/admin/campaigns/applications/${applied.body.application.id}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED" });
    const deliverable = await adminAgent
      .post(`/api/admin/campaigns/${campaign.id}/deliverables`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ title: "Deliverable" });
    const submitted = await agent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", csrfToken)
      .send({ deliverableId: deliverable.body.deliverable.id, postUrl: "https://x.com/1", platform: "X" });

    const res = await agent
      .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "APPROVE" });

    expect(res.status).toBe(403);
  });
});
