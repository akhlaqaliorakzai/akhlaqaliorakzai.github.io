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

  it("excludes a campaign the creator has already applied to, regardless of that application's status", async () => {
    const { campaign } = await setupActiveCampaign();
    const { agent, csrfToken } = await registerCreatorViaHttp();

    const applied = await agent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfToken).send({});
    let res = await agent.get("/api/creators/campaigns");
    expect(res.body.items.some((c: { id: string }) => c.id === campaign.id)).toBe(false);

    // Still excluded after withdrawal — "any application row," not "any PENDING one."
    await agent
      .post(`/api/creators/campaigns/applications/${applied.body.application.id}/withdraw`)
      .set("X-CSRF-Token", csrfToken);
    res = await agent.get("/api/creators/campaigns");
    expect(res.body.items.some((c: { id: string }) => c.id === campaign.id)).toBe(false);
  });

  it("excludes a campaign where the creator is already an ACTIVE participant, even with no application row at all", async () => {
    const { campaign, admin } = await setupActiveCampaign();
    const { agent, email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    const assign = await adminAgent
      .post(`/api/admin/campaigns/${campaign.id}/participants`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ creatorProfileId });
    expect(assign.status).toBe(201);

    const res = await agent.get("/api/creators/campaigns");
    expect(res.body.items.some((c: { id: string }) => c.id === campaign.id)).toBe(false);
  });

  it("excludes a campaign whose application deadline has passed, and includes one whose deadline hasn't", async () => {
    const { campaign: expired } = await setupActiveCampaign({ applicationDeadline: new Date(Date.now() - 86_400_000) });
    const { campaign: open } = await setupActiveCampaign({ applicationDeadline: new Date(Date.now() + 86_400_000) });

    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/creators/campaigns");

    expect(res.body.items.some((c: { id: string }) => c.id === expired.id)).toBe(false);
    expect(res.body.items.some((c: { id: string }) => c.id === open.id)).toBe(true);
  });

  it("never excludes a withdrawn application or a removed participation from the creator's own historical views", async () => {
    const { campaign, admin } = await setupActiveCampaign();
    const { agent, csrfToken, email } = await registerCreatorViaHttp();

    const applied = await agent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfToken).send({});
    await agent
      .post(`/api/creators/campaigns/applications/${applied.body.application.id}/withdraw`)
      .set("X-CSRF-Token", csrfToken);

    const mine = await agent.get("/api/creators/campaigns/applications/mine");
    expect(mine.body.applications.some((a: { id: string; status: string }) => a.id === applied.body.application.id && a.status === "WITHDRAWN")).toBe(true);

    // Separately: a removed participant's history must also survive.
    const creatorProfileId = await getCreatorProfileId(email);
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    const assign = await adminAgent
      .post(`/api/admin/campaigns/${campaign.id}/participants`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ creatorProfileId });
    await adminAgent
      .post(`/api/admin/campaigns/participants/${assign.body.participant.id}/remove`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ reason: "No longer needed" });

    const participations = await agent.get("/api/creators/campaigns/participations/mine");
    expect(
      participations.body.participations.some(
        (p: { id: string; status: string }) => p.id === assign.body.participant.id && p.status === "REMOVED",
      ),
    ).toBe(true);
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

describe("creator application history: review-note privacy", () => {
  it("still returns every field the Creator Portal needs for its own application history", async () => {
    const { campaign } = await setupActiveCampaign();
    const { agent, csrfToken } = await registerCreatorViaHttp();

    const applied = await agent
      .post(`/api/creators/campaigns/${campaign.id}/apply`)
      .set("X-CSRF-Token", csrfToken)
      .send({ message: "I'd love to join" });

    const mine = await agent.get("/api/creators/campaigns/applications/mine");
    expect(mine.status).toBe(200);
    const app = mine.body.applications[0];
    expect(app).toMatchObject({
      id: applied.body.application.id,
      campaignId: campaign.id,
      status: "PENDING",
      message: "I'd love to join",
      withdrawnAt: null,
      campaign: { id: campaign.id, title: campaign.title, slug: campaign.slug, status: "ACTIVE" },
    });
    expect(app.createdAt).toBeTruthy();
    expect(app.updatedAt).toBeTruthy();
    expect("reviewedAt" in app).toBe(true);
  });

  it("never exposes the admin's internal reviewNote in the creator's own application history", async () => {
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
      .send({ decision: "ACCEPTED", reviewNote: "INTERNAL ONLY: borderline accept" });

    const mine = await creatorAgent.get("/api/creators/campaigns/applications/mine");
    expect(mine.status).toBe(200);
    const app = mine.body.applications[0];
    expect(app.status).toBe("ACCEPTED");
    expect("reviewNote" in app).toBe(false);
    expect(JSON.stringify(mine.body)).not.toContain("borderline accept");
  });

  it("never exposes reviewedByUserId in the creator's own application history", async () => {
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
      .send({ decision: "REJECTED" });

    const mine = await creatorAgent.get("/api/creators/campaigns/applications/mine");
    const app = mine.body.applications[0];
    expect("reviewedByUserId" in app).toBe(false);
  });

  it("never returns another creator's application in this creator's own history", async () => {
    const { campaign } = await setupActiveCampaign();
    const { agent: creatorA, csrfToken: csrfA } = await registerCreatorViaHttp();
    const { agent: creatorB, csrfToken: csrfB } = await registerCreatorViaHttp();

    await creatorA.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfA).send({});
    await creatorB.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", csrfB).send({});

    const aMine = await creatorA.get("/api/creators/campaigns/applications/mine");
    expect(aMine.body.applications).toHaveLength(1);
    const bMine = await creatorB.get("/api/creators/campaigns/applications/mine");
    expect(bMine.body.applications).toHaveLength(1);
    expect(aMine.body.applications[0].id).not.toBe(bMine.body.applications[0].id);
  });

  it("leaves the Admin-facing decision response and application list unchanged — reviewNote and reviewedByUserId still present", async () => {
    const { campaign, admin } = await setupActiveCampaign();
    const { agent: creatorAgent, csrfToken: creatorCsrf } = await registerCreatorViaHttp();
    const applied = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/apply`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({});

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    const decision = await adminAgent
      .post(`/api/admin/campaigns/applications/${applied.body.application.id}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED", reviewNote: "Admin-visible note" });

    expect(decision.body.application.reviewNote).toBe("Admin-visible note");
    expect(decision.body.application.reviewedByUserId).toBeTruthy();

    const adminList = await adminAgent.get("/api/admin/campaigns/applications/list");
    expect(adminList.status).toBe(200);
    const listed = adminList.body.items.find((a: { id: string }) => a.id === applied.body.application.id);
    expect(listed.reviewNote).toBe("Admin-visible note");
    expect(listed.reviewedByUserId).toBeTruthy();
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

  it("includes deliverable instructions in the creator-facing deliverables response", async () => {
    const { campaign, admin, creatorAgent } = await acceptedParticipantSetup();
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    const created = await adminAgent
      .post(`/api/admin/campaigns/${campaign.id}/deliverables`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ title: "Post a video", platform: "YOUTUBE", instructions: "Mention the discount code in the first 10 seconds." });

    const res = await creatorAgent.get(`/api/creators/campaigns/${campaign.id}/deliverables`);
    const found = res.body.deliverables.find((d: { id: string }) => d.id === created.body.deliverable.id);
    expect(found?.instructions).toBe("Mention the discount code in the first 10 seconds.");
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
