import { describe, expect, it } from "vitest";
import {
  createActiveCampaignDirectly,
  createAdminDirectly,
  createBrandDirectly,
  getCreatorProfileId,
  loginViaHttp,
  registerCreatorViaHttp,
} from "./helpers.js";
import { prisma } from "../src/db/prisma.js";

async function setupActiveCampaign(overrides: Parameters<typeof createActiveCampaignDirectly>[2] = {}) {
  const brand = await createBrandDirectly();
  const admin = await createAdminDirectly();
  const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId, overrides);
  return { brand, admin, campaign };
}

describe("creator campaign discovery", () => {
  it("lists only ACTIVE campaigns", async () => {
    const { campaign } = await setupActiveCampaign();
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    await prisma.campaign.create({
      data: {
        brandId: brand.brandProfileId,
        createdByUserId: admin.userId,
        title: "Draft one",
        slug: `draft-${Date.now()}`,
        description: "d",
        objective: "o",
        status: "DRAFT",
      },
    });

    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/creators/campaigns");

    expect(res.status).toBe(200);
    expect(res.body.items.some((c: { id: string }) => c.id === campaign.id)).toBe(true);
    expect(res.body.items.some((c: { title: string }) => c.title === "Draft one")).toBe(false);
  });

  it("404s on a DRAFT campaign's detail route for a creator", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const draft = await prisma.campaign.create({
      data: {
        brandId: brand.brandProfileId,
        createdByUserId: admin.userId,
        title: "Hidden draft",
        slug: `hidden-draft-${Date.now()}`,
        description: "d",
        objective: "o",
        status: "DRAFT",
      },
    });

    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get(`/api/creators/campaigns/${draft.id}`);
    expect(res.status).toBe(404);
  });

  it("an accepted participant can still view a campaign's detail after it's paused or completed", async () => {
    const { campaign, admin } = await setupActiveCampaign();
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const applied = await agent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfToken).send({});

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    await adminAgent
      .post(`/api/admin/campaigns/applications/${applied.body.application.id}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED" });
    await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "COMPLETED" } });

    const res = await agent.get(`/api/creators/campaigns/${campaign.id}`);
    expect(res.status).toBe(200);
    expect(res.body.campaign.brand.companyName).toBeTruthy();
  });

  it("a creator with no relationship to a PAUSED campaign still gets 404", async () => {
    const { campaign } = await setupActiveCampaign();
    await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "PAUSED" } });

    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get(`/api/creators/campaigns/${campaign.id}`);
    expect(res.status).toBe(404);
  });
});

describe("creator applications", () => {
  it("applies successfully to an active campaign", async () => {
    const { campaign } = await setupActiveCampaign();
    const { agent, csrfToken } = await registerCreatorViaHttp();

    const res = await agent
      .post(`/api/creators/campaigns/${campaign.id}/apply`)
      .set("X-CSRF-Token", csrfToken)
      .send({ message: "I'd love to join" });

    expect(res.status).toBe(201);
    expect(res.body.application.status).toBe("PENDING");
  });

  it("rejects a duplicate application", async () => {
    const { campaign } = await setupActiveCampaign();
    const { agent, csrfToken } = await registerCreatorViaHttp();

    await agent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfToken).send({});
    const second = await agent
      .post(`/api/creators/campaigns/${campaign.id}/apply`)
      .set("X-CSRF-Token", csrfToken)
      .send({});

    expect(second.status).toBe(409);
  });

  it("rejects applying to a PAUSED campaign", async () => {
    const { campaign } = await setupActiveCampaign();
    await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "PAUSED" } });

    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfToken).send({});

    expect(res.status).toBe(409);
  });

  it("rejects applying after the application deadline", async () => {
    const { campaign } = await setupActiveCampaign({ applicationDeadline: new Date(Date.now() - 86_400_000) });
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfToken).send({});
    expect(res.status).toBe(409);
  });

  it("lets a creator withdraw their own PENDING application", async () => {
    const { campaign } = await setupActiveCampaign();
    const { agent, csrfToken } = await registerCreatorViaHttp();

    const applied = await agent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfToken).send({});
    const res = await agent
      .post(`/api/creators/campaigns/applications/${applied.body.application.id}/withdraw`)
      .set("X-CSRF-Token", csrfToken);

    expect(res.status).toBe(200);

    const mine = await agent.get("/api/creators/campaigns/applications/mine");
    expect(mine.body.applications[0].status).toBe("WITHDRAWN");
  });

  it("admin accepts an application, which creates an active participant", async () => {
    const { campaign, admin } = await setupActiveCampaign();
    const { agent: creatorAgent, csrfToken: creatorCsrf, email } = await registerCreatorViaHttp();

    const applied = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/apply`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({});

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    const decision = await adminAgent
      .post(`/api/admin/campaigns/applications/${applied.body.application.id}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED" });

    expect(decision.status).toBe(200);
    expect(decision.body.application.status).toBe("ACCEPTED");

    const creatorProfileId = await getCreatorProfileId(email);
    const participant = await prisma.campaignParticipant.findFirst({
      where: { campaignId: campaign.id, creatorProfileId },
    });
    expect(participant?.status).toBe("ACTIVE");
  });

  it("admin rejects an application without creating a participant", async () => {
    const { campaign, admin } = await setupActiveCampaign();
    const { agent: creatorAgent, csrfToken: creatorCsrf, email } = await registerCreatorViaHttp();

    const applied = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/apply`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({});

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    const decision = await adminAgent
      .post(`/api/admin/campaigns/applications/${applied.body.application.id}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "REJECTED", reviewNote: "Not a fit" });

    expect(decision.status).toBe(200);
    expect(decision.body.application.status).toBe("REJECTED");

    const creatorProfileId = await getCreatorProfileId(email);
    const participant = await prisma.campaignParticipant.findFirst({
      where: { campaignId: campaign.id, creatorProfileId },
    });
    expect(participant).toBeNull();
  });

  it("rejects deciding an application twice", async () => {
    const { campaign, admin } = await setupActiveCampaign();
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

    const second = await adminAgent
      .post(`/api/admin/campaigns/applications/${applied.body.application.id}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "REJECTED" });

    expect(second.status).toBe(409);
  });
});

describe("deliverables and submissions", () => {
  async function acceptedParticipantSetup(requiresBrandApproval = false) {
    const { campaign, admin, brand } = await setupActiveCampaign({ requiresBrandApproval });
    const { agent: creatorAgent, csrfToken: creatorCsrf, email } = await registerCreatorViaHttp();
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

    return { campaign, admin, brand, creatorAgent, creatorCsrf, email, adminAgent, adminCsrf, deliverable: deliverable.body.deliverable };
  }

  it("creator sees their deliverable after acceptance", async () => {
    const { campaign, creatorAgent, deliverable } = await acceptedParticipantSetup();
    const res = await creatorAgent.get(`/api/creators/campaigns/${campaign.id}/deliverables`);
    expect(res.status).toBe(200);
    expect(res.body.deliverables.some((d: { id: string }) => d.id === deliverable.id)).toBe(true);
  });

  it("creator cannot see deliverables for a campaign they are not a participant of", async () => {
    const { campaign: otherCampaign } = await setupActiveCampaign();
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get(`/api/creators/campaigns/${otherCampaign.id}/deliverables`);
    expect(res.status).toBe(403);
  });

  it("creator submits content for their deliverable", async () => {
    const { campaign, creatorAgent, creatorCsrf, deliverable } = await acceptedParticipantSetup();

    const res = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    expect(res.status).toBe(201);
    expect(res.body.submission.status).toBe("SUBMITTED");
    expect(res.body.submission.versions).toHaveLength(1);
  });

  it("rejects submitting for a deliverable from a different campaign", async () => {
    // creatorAgent is an ACTIVE participant of `campaign` — the deliverable
    // it tries to submit against belongs to a wholly unrelated campaign, so
    // this must fail on "deliverable doesn't belong to this campaign" (400),
    // not "not a participant" (403).
    const { campaign, creatorAgent, creatorCsrf } = await acceptedParticipantSetup();
    const { campaign: otherCampaign, admin } = await setupActiveCampaign();
    const { agent: otherAdminAgent, csrfToken: otherAdminCsrf } = await loginViaHttp(admin.email, admin.password);
    const otherDeliverable = await otherAdminAgent
      .post(`/api/admin/campaigns/${otherCampaign.id}/deliverables`)
      .set("X-CSRF-Token", otherAdminCsrf)
      .send({ title: "Unrelated" });

    const res = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: otherDeliverable.body.deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    expect(res.status).toBe(400);
  });

  it("rejects a second submission to the same deliverable while still SUBMITTED", async () => {
    const { campaign, creatorAgent, creatorCsrf, deliverable } = await acceptedParticipantSetup();
    await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    const second = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/2", platform: "X" });

    expect(second.status).toBe(409);
  });

  it("allows resubmission after CHANGES_REQUESTED and preserves version history", async () => {
    const { campaign, creatorAgent, creatorCsrf, adminAgent, adminCsrf, deliverable } =
      await acceptedParticipantSetup();

    const submitted = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    await adminAgent
      .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ action: "REQUEST_CHANGES", comments: "Fix the caption" });

    const resubmitted = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1-fixed", platform: "X" });

    expect(resubmitted.status).toBe(201);
    expect(resubmitted.body.submission.status).toBe("SUBMITTED");
    expect(resubmitted.body.submission.versions).toHaveLength(2);
    expect(resubmitted.body.submission.reviews).toHaveLength(1);
  });

  it("admin approves a submission directly when the campaign does not require brand approval", async () => {
    const { campaign, creatorAgent, creatorCsrf, adminAgent, adminCsrf, deliverable } =
      await acceptedParticipantSetup(false);

    const submitted = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    const res = await adminAgent
      .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ action: "APPROVE" });

    expect(res.status).toBe(200);
    expect(res.body.submission.status).toBe("APPROVED");
  });

  it("rejects FORWARD_TO_BRAND when the campaign does not require brand approval", async () => {
    const { campaign, creatorAgent, creatorCsrf, adminAgent, adminCsrf, deliverable } =
      await acceptedParticipantSetup(false);

    const submitted = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    const res = await adminAgent
      .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ action: "FORWARD_TO_BRAND" });

    expect(res.status).toBe(409);
  });
});
