import { describe, expect, it } from "vitest";
import {
  createActiveCampaignDirectly,
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  registerCreatorViaHttp,
} from "./helpers.js";
import { prisma } from "../src/db/prisma.js";

/**
 * E2E Task 4, Defect B — participant limits must be concurrency-safe.
 * `decideApplication` (applications.service.ts) now locks the campaign's
 * own row (`SELECT ... FOR UPDATE`) before counting ACTIVE participants,
 * inside the same transaction as the application-status update and
 * participant creation. These tests prove the race is actually closed —
 * not merely that the code "looks" atomic — by firing two real,
 * genuinely-overlapping HTTP requests via Promise.all, never sequential
 * awaits disguised as a concurrency test.
 */
async function setupCampaignWithLimit(participantLimit: number) {
  const brand = await createBrandDirectly();
  const admin = await createAdminDirectly();
  const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId, { participantLimit });
  return { brand, admin, campaign };
}

async function applyAsNewCreator(campaignId: string) {
  const { agent, csrfToken, email } = await registerCreatorViaHttp();
  const res = await agent.post(`/api/creators/campaigns/${campaignId}/apply`).set("X-CSRF-Token", csrfToken).send({});
  return { applicationId: res.body.application.id as string, email };
}

describe("participant-limit concurrency (E2E Task 4, Defect B)", () => {
  it("two genuinely concurrent acceptances for a campaign with 1 slot: exactly one succeeds, the other is rejected with the limit-reached conflict", async () => {
    const { campaign, admin } = await setupCampaignWithLimit(1);
    const appA = await applyAsNewCreator(campaign.id);
    const appB = await applyAsNewCreator(campaign.id);

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);

    // Fired together via Promise.all, not one `await`ed before the other —
    // both requests are in flight and reach the service's transaction at
    // essentially the same time, which is the actual condition this fix
    // must handle correctly.
    const [resA, resB] = await Promise.all([
      adminAgent
        .post(`/api/admin/campaigns/applications/${appA.applicationId}/decision`)
        .set("X-CSRF-Token", adminCsrf)
        .send({ decision: "ACCEPTED" }),
      adminAgent
        .post(`/api/admin/campaigns/applications/${appB.applicationId}/decision`)
        .set("X-CSRF-Token", adminCsrf)
        .send({ decision: "ACCEPTED" }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([200, 409]);

    const winner = resA.status === 200 ? resA : resB;
    const loser = resA.status === 200 ? resB : resA;
    expect(winner.body.application.status).toBe("ACCEPTED");
    expect(loser.body.error).toMatch(/participant limit/i);

    // The final, persisted participant count must never exceed the limit —
    // this is the actual invariant, checked against the database directly,
    // not inferred from HTTP status codes alone.
    const activeCount = await prisma.campaignParticipant.count({
      where: { campaignId: campaign.id, status: "ACTIVE" },
    });
    expect(activeCount).toBe(1);

    // The losing application's decision never completed (the transaction
    // rolled back before updating it) — it must remain PENDING, not
    // silently flipped to some other state.
    const loserApplicationId = resA.status === 200 ? appB.applicationId : appA.applicationId;
    const loserApplication = await prisma.campaignApplication.findUniqueOrThrow({ where: { id: loserApplicationId } });
    expect(loserApplication.status).toBe("PENDING");

    // The winner's application and its participant record are consistent
    // with each other.
    const winnerApplicationId = resA.status === 200 ? appA.applicationId : appB.applicationId;
    const winnerApplication = await prisma.campaignApplication.findUniqueOrThrow({ where: { id: winnerApplicationId } });
    expect(winnerApplication.status).toBe("ACCEPTED");
    const winnerParticipant = await prisma.campaignParticipant.findFirst({
      where: { applicationId: winnerApplicationId },
    });
    expect(winnerParticipant?.status).toBe("ACTIVE");
  });

  it("acceptance below the participant limit still works normally", async () => {
    const { campaign, admin } = await setupCampaignWithLimit(2);
    const app = await applyAsNewCreator(campaign.id);
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);

    const res = await adminAgent
      .post(`/api/admin/campaigns/applications/${app.applicationId}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED" });

    expect(res.status).toBe(200);
    expect(res.body.application.status).toBe("ACCEPTED");
  });

  it("acceptance is rejected once the limit is already reached (sequential, non-racing case)", async () => {
    const { campaign, admin } = await setupCampaignWithLimit(1);
    const first = await applyAsNewCreator(campaign.id);
    const second = await applyAsNewCreator(campaign.id);
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);

    const firstDecision = await adminAgent
      .post(`/api/admin/campaigns/applications/${first.applicationId}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED" });
    expect(firstDecision.status).toBe(200);

    const secondDecision = await adminAgent
      .post(`/api/admin/campaigns/applications/${second.applicationId}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED" });
    expect(secondDecision.status).toBe(409);
    expect(secondDecision.body.error).toMatch(/participant limit/i);
  });

  it("duplicate decisions for the same application remain safe even with a participant limit in play", async () => {
    const { campaign, admin } = await setupCampaignWithLimit(1);
    const app = await applyAsNewCreator(campaign.id);
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);

    const first = await adminAgent
      .post(`/api/admin/campaigns/applications/${app.applicationId}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED" });
    expect(first.status).toBe(200);

    const second = await adminAgent
      .post(`/api/admin/campaigns/applications/${app.applicationId}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "REJECTED" });
    expect(second.status).toBe(409);

    const activeCount = await prisma.campaignParticipant.count({
      where: { campaignId: campaign.id, status: "ACTIVE" },
    });
    expect(activeCount).toBe(1); // the duplicate attempt never created a second participant
  });

  it("applications on different campaigns never block or interfere with each other's limit checks", async () => {
    const { campaign: campaignX } = await setupCampaignWithLimit(1);
    const { campaign: campaignY, admin } = await setupCampaignWithLimit(1);
    const appX = await applyAsNewCreator(campaignX.id);
    const appY = await applyAsNewCreator(campaignY.id);

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);

    const [resX, resY] = await Promise.all([
      adminAgent
        .post(`/api/admin/campaigns/applications/${appX.applicationId}/decision`)
        .set("X-CSRF-Token", adminCsrf)
        .send({ decision: "ACCEPTED" }),
      adminAgent
        .post(`/api/admin/campaigns/applications/${appY.applicationId}/decision`)
        .set("X-CSRF-Token", adminCsrf)
        .send({ decision: "ACCEPTED" }),
    ]);

    // Each campaign has its own row lock — neither should block or fail
    // because of the other's concurrent, unrelated decision.
    expect(resX.status).toBe(200);
    expect(resY.status).toBe(200);
  });
});
