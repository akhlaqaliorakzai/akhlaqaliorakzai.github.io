import { describe, expect, it } from "vitest";
import {
  createActiveCampaignDirectly,
  createAdminDirectly,
  createBrandDirectly,
  DEFAULT_PASSWORD,
  getCreatorProfileId,
  loginViaHttp,
  registerCreatorViaHttp,
} from "./helpers.js";

async function listNotifications(agent: Awaited<ReturnType<typeof loginViaHttp>>["agent"]) {
  return agent.get("/api/notifications").query({ pageSize: 50 });
}

describe("campaign review notifications", () => {
  it("notifies every Admin when a Brand submits a campaign for review", async () => {
    const admin1 = await createAdminDirectly();
    const admin2 = await createAdminDirectly();
    const brand = await createBrandDirectly();
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);

    const created = await brandAgent
      .post("/api/brands/campaigns")
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Notify Test Campaign", description: "A full description here.", objective: "Grow reach", targetPlatforms: ["X"] });
    const campaignId = created.body.campaign.id;
    await brandAgent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Post a thread", platform: "X" });
    await brandAgent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", brandCsrf).send({});

    for (const admin of [admin1, admin2]) {
      const { agent } = await loginViaHttp(admin.email, admin.password);
      const res = await listNotifications(agent);
      expect(res.status).toBe(200);
      expect(res.body.unreadCount).toBeGreaterThanOrEqual(1);
      const found = res.body.items.find(
        (n: { type: string; targetId: string }) => n.type === "CAMPAIGN_SUBMITTED_FOR_REVIEW" && n.targetId === campaignId,
      );
      expect(found).toBeDefined();
      expect(found.readAt).toBeNull();
    }
  });

  it("notifies the Brand when Admin decides on their campaign review", async () => {
    const brand = await createBrandDirectly();
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const created = await brandAgent
      .post("/api/brands/campaigns")
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Decision Notify Campaign", description: "A full description here.", objective: "Grow reach", targetPlatforms: ["X"] });
    const campaignId = created.body.campaign.id;
    await brandAgent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Post a thread", platform: "X" });
    await brandAgent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", brandCsrf).send({});

    const admin = await createAdminDirectly();
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    await adminAgent
      .post(`/api/admin/campaigns/${campaignId}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ action: "REQUEST_CHANGES", comments: "Please add more detail" });

    const res = await listNotifications(brandAgent);
    const found = res.body.items.find(
      (n: { type: string; targetId: string }) => n.type === "CAMPAIGN_REVIEWED" && n.targetId === campaignId,
    );
    expect(found).toBeDefined();
    expect(found.title).toMatch(/changes/i);
  });
});

describe("submission notifications", () => {
  async function setupCampaignAndParticipant(requiresBrandApproval: boolean) {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId, { requiresBrandApproval });

    const { agent: creatorAgent, csrfToken: creatorCsrf, email: creatorEmail } = await registerCreatorViaHttp();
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

    return { brand, admin, adminAgent, adminCsrf, campaign, creatorAgent, creatorCsrf, creatorEmail, deliverable: deliverable.body.deliverable };
  }

  it("notifies every Admin when a creator submits", async () => {
    const admin2 = await createAdminDirectly();
    const { admin, adminAgent, adminCsrf, campaign, creatorAgent, creatorCsrf, deliverable } =
      await setupCampaignAndParticipant(false);

    await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    for (const a of [{ agent: adminAgent }, await loginViaHttp(admin2.email, admin2.password)]) {
      const res = await listNotifications(a.agent);
      const found = res.body.items.find((n: { type: string }) => n.type === "SUBMISSION_CREATED");
      expect(found).toBeDefined();
    }
    void adminCsrf;
    void admin;
  });

  it("notifies the Brand when Admin forwards a submission", async () => {
    const { brand, adminAgent, adminCsrf, campaign, creatorAgent, creatorCsrf, deliverable } =
      await setupCampaignAndParticipant(true);

    const submitted = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    await adminAgent
      .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ action: "FORWARD_TO_BRAND" });

    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    const res = await listNotifications(brandAgent);
    const found = res.body.items.find(
      (n: { type: string; targetId: string }) => n.type === "SUBMISSION_REVIEWED" && n.targetId === submitted.body.submission.id,
    );
    expect(found).toBeDefined();
    expect(found.title).toMatch(/ready for your review/i);
  });

  it("ALSO notifies the Creator (new this phase) when Admin forwards their submission to the Brand — the existing Brand notification is unaffected", async () => {
    const { brand, adminAgent, adminCsrf, campaign, creatorAgent, creatorCsrf, creatorEmail, deliverable } =
      await setupCampaignAndParticipant(true);

    const submitted = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    await adminAgent
      .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ action: "FORWARD_TO_BRAND" });

    // Brand side — same assertion as the test above, re-confirmed unchanged.
    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    const brandRes = await listNotifications(brandAgent);
    expect(
      brandRes.body.items.some(
        (n: { type: string; targetId: string }) => n.type === "SUBMISSION_REVIEWED" && n.targetId === submitted.body.submission.id,
      ),
    ).toBe(true);

    // Creator side — the new notification.
    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const creatorRes = await listNotifications(creatorLoginAgent);
    const found = creatorRes.body.items.find(
      (n: { type: string; targetId: string }) => n.type === "SUBMISSION_FORWARDED_TO_BRAND" && n.targetId === submitted.body.submission.id,
    );
    expect(found).toBeDefined();
    expect(found.title).toMatch(/now with the brand/i);
  });

  it("prevents a duplicate 'forwarded to brand' notification under truly concurrent forward requests", async () => {
    const { adminAgent, adminCsrf, campaign, creatorAgent, creatorCsrf, creatorEmail, deliverable } =
      await setupCampaignAndParticipant(true);

    const submitted = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    const [first, second] = await Promise.all([
      adminAgent
        .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
        .set("X-CSRF-Token", adminCsrf)
        .send({ action: "FORWARD_TO_BRAND" }),
      adminAgent
        .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
        .set("X-CSRF-Token", adminCsrf)
        .send({ action: "FORWARD_TO_BRAND" }),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const matches = res.body.items.filter(
      (n: { type: string; targetId: string }) => n.type === "SUBMISSION_FORWARDED_TO_BRAND" && n.targetId === submitted.body.submission.id,
    );
    expect(matches).toHaveLength(1);
  });

  it("notifies the Creator when Admin decides directly (no forward)", async () => {
    const { adminAgent, adminCsrf, campaign, creatorAgent, creatorCsrf, creatorEmail, deliverable } =
      await setupCampaignAndParticipant(false);

    const submitted = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });

    await adminAgent
      .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ action: "APPROVE" });

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const found = res.body.items.find(
      (n: { type: string; targetId: string }) => n.type === "SUBMISSION_REVIEWED" && n.targetId === submitted.body.submission.id,
    );
    expect(found).toBeDefined();
    expect(found.title).toMatch(/approved/i);
  });

  it("notifies the Creator when the Brand decides on a forwarded submission", async () => {
    const { brand, adminAgent, adminCsrf, campaign, creatorAgent, creatorCsrf, creatorEmail, deliverable } =
      await setupCampaignAndParticipant(true);

    const submitted = await creatorAgent
      .post(`/api/creators/campaigns/${campaign.id}/submissions`)
      .set("X-CSRF-Token", creatorCsrf)
      .send({ deliverableId: deliverable.id, postUrl: "https://x.com/post/1", platform: "X" });
    await adminAgent
      .post(`/api/admin/campaigns/submissions/${submitted.body.submission.id}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ action: "FORWARD_TO_BRAND" });

    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    await brandAgent
      .post(`/api/brands/campaigns/submissions/${submitted.body.submission.id}/review`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ action: "REJECT" });

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const found = res.body.items.find(
      (n: { type: string; targetId: string }) => n.type === "SUBMISSION_REVIEWED" && n.targetId === submitted.body.submission.id,
    );
    expect(found).toBeDefined();
    expect(found.title).toMatch(/not approved/i);
  });
});

describe("application decision notifications", () => {
  async function setupPendingApplication() {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);
    const { agent: creatorAgent, csrfToken: creatorCsrf, email: creatorEmail } = await registerCreatorViaHttp();
    const applied = await creatorAgent.post(`/api/creators/campaigns/${campaign.id}/apply`).set("X-CSRF-Token", creatorCsrf).send({});
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    return { admin, adminAgent, adminCsrf, campaign, creatorEmail, applicationId: applied.body.application.id as string };
  }

  it("notifies the creator when their application is accepted, with no review note ever included", async () => {
    const { adminAgent, adminCsrf, creatorEmail, applicationId } = await setupPendingApplication();

    await adminAgent
      .post(`/api/admin/campaigns/applications/${applicationId}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "ACCEPTED", reviewNote: "Private note the creator must never see" });

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const found = res.body.items.find((n: { type: string; targetId: string }) => n.type === "APPLICATION_ACCEPTED" && n.targetId === applicationId);
    expect(found).toBeDefined();
    expect(found.title).toMatch(/accepted/i);
    expect(found.body).not.toMatch(/private note/i);
    expect(JSON.stringify(found)).not.toMatch(/Private note the creator must never see/);
  });

  it("notifies the creator when their application is rejected, with no review note ever included", async () => {
    const { adminAgent, adminCsrf, creatorEmail, applicationId } = await setupPendingApplication();

    await adminAgent
      .post(`/api/admin/campaigns/applications/${applicationId}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "REJECTED", reviewNote: "Not a fit — internal reasoning" });

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const found = res.body.items.find((n: { type: string; targetId: string }) => n.type === "APPLICATION_REJECTED" && n.targetId === applicationId);
    expect(found).toBeDefined();
    expect(found.title).toMatch(/not accepted/i);
    expect(JSON.stringify(found)).not.toMatch(/internal reasoning/);
  });

  it("creates no notification when a decision attempt fails (application already decided)", async () => {
    const { adminAgent, adminCsrf, creatorEmail, applicationId } = await setupPendingApplication();

    await adminAgent.post(`/api/admin/campaigns/applications/${applicationId}/decision`).set("X-CSRF-Token", adminCsrf).send({ decision: "ACCEPTED" });
    const second = await adminAgent
      .post(`/api/admin/campaigns/applications/${applicationId}/decision`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "REJECTED" });
    expect(second.status).toBe(409);

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const matches = res.body.items.filter((n: { targetId: string }) => n.targetId === applicationId);
    // Exactly one notification (from the first, successful decision) — the
    // failed second attempt must not have created a second one.
    expect(matches).toHaveLength(1);
    expect(matches[0].type).toBe("APPLICATION_ACCEPTED");
  });

  it("prevents a duplicate notification under truly concurrent decide requests on the same application", async () => {
    const { adminAgent, adminCsrf, creatorEmail, applicationId } = await setupPendingApplication();

    const [first, second] = await Promise.all([
      adminAgent.post(`/api/admin/campaigns/applications/${applicationId}/decision`).set("X-CSRF-Token", adminCsrf).send({ decision: "ACCEPTED" }),
      adminAgent.post(`/api/admin/campaigns/applications/${applicationId}/decision`).set("X-CSRF-Token", adminCsrf).send({ decision: "REJECTED" }),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const matches = res.body.items.filter((n: { targetId: string }) => n.targetId === applicationId);
    expect(matches).toHaveLength(1);
  });
});

describe("payment notifications", () => {
  async function createPaymentAsAdmin(overrides: Record<string, unknown> = {}) {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post("/api/admin/payments")
      .set("X-CSRF-Token", csrfToken)
      .send({ creatorProfileId, amountCents: 10_000, description: "Test payment", ...overrides });
    return { creatorEmail: email, agent, csrfToken, paymentId: res.body.payment.id as string };
  }

  it("notifies the creator when a payment record is created", async () => {
    const { creatorEmail, paymentId } = await createPaymentAsAdmin();

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const found = res.body.items.find((n: { type: string; targetId: string }) => n.type === "PAYMENT_RECORD_CREATED" && n.targetId === paymentId);
    expect(found).toBeDefined();
  });

  it("notifies the creator when a payment's status changes", async () => {
    const { creatorEmail, agent, csrfToken, paymentId } = await createPaymentAsAdmin();
    await agent.post(`/api/admin/payments/${paymentId}/status`).set("X-CSRF-Token", csrfToken).send({ status: "PROCESSING" });

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const found = res.body.items.find((n: { type: string; targetId: string }) => n.type === "PAYMENT_STATUS_CHANGED" && n.targetId === paymentId);
    expect(found).toBeDefined();
    expect(found.body).toMatch(/PROCESSING/);
  });

  it("creates no status-change notification when the transition itself is invalid", async () => {
    const { creatorEmail, agent, csrfToken, paymentId } = await createPaymentAsAdmin();
    // PENDING -> PAID directly, skipping PROCESSING, is not a valid transition.
    const res = await agent.post(`/api/admin/payments/${paymentId}/status`).set("X-CSRF-Token", csrfToken).send({ status: "PAID" });
    expect(res.status).toBe(409);

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const notifs = await listNotifications(creatorLoginAgent);
    expect(notifs.body.items.some((n: { type: string; targetId: string }) => n.type === "PAYMENT_STATUS_CHANGED" && n.targetId === paymentId)).toBe(false);
  });

  it("prevents a duplicate status-change notification under truly concurrent requests on the same payment", async () => {
    const { creatorEmail, agent, csrfToken, paymentId } = await createPaymentAsAdmin();

    const [first, second] = await Promise.all([
      agent.post(`/api/admin/payments/${paymentId}/status`).set("X-CSRF-Token", csrfToken).send({ status: "PROCESSING" }),
      agent.post(`/api/admin/payments/${paymentId}/status`).set("X-CSRF-Token", csrfToken).send({ status: "FAILED" }),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const matches = res.body.items.filter((n: { type: string; targetId: string }) => n.type === "PAYMENT_STATUS_CHANGED" && n.targetId === paymentId);
    expect(matches).toHaveLength(1);
  });
});

describe("social statistics review notifications", () => {
  async function setupPendingSocialSubmission() {
    const { agent: creatorAgent, csrfToken: creatorCsrf, email: creatorEmail } = await registerCreatorViaHttp();
    const submit = await creatorAgent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", creatorCsrf)
      .send({ followerCount: 5000 });
    const admin = await createAdminDirectly();
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    return { creatorEmail, adminAgent, adminCsrf, submissionId: submit.body.submission.id as string };
  }

  it("notifies the creator when their social statistics are approved, with no review note ever included", async () => {
    const { creatorEmail, adminAgent, adminCsrf, submissionId } = await setupPendingSocialSubmission();

    await adminAgent
      .post(`/api/admin/social-metrics/${submissionId}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "APPROVED", reviewNote: "Looks right — internal confirmation" });

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const found = res.body.items.find((n: { type: string; targetId: string }) => n.type === "SOCIAL_METRICS_APPROVED" && n.targetId === submissionId);
    expect(found).toBeDefined();
    expect(JSON.stringify(found)).not.toMatch(/internal confirmation/);
  });

  it("notifies the creator when their social statistics are rejected, with no review note ever included", async () => {
    const { creatorEmail, adminAgent, adminCsrf, submissionId } = await setupPendingSocialSubmission();

    await adminAgent
      .post(`/api/admin/social-metrics/${submissionId}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "REJECTED", reviewNote: "Doesn't match — private admin reasoning" });

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const found = res.body.items.find((n: { type: string; targetId: string }) => n.type === "SOCIAL_METRICS_REJECTED" && n.targetId === submissionId);
    expect(found).toBeDefined();
    expect(JSON.stringify(found)).not.toMatch(/private admin reasoning/);
  });

  it("creates no notification when a review attempt fails (submission already reviewed)", async () => {
    const { creatorEmail, adminAgent, adminCsrf, submissionId } = await setupPendingSocialSubmission();

    await adminAgent.post(`/api/admin/social-metrics/${submissionId}/review`).set("X-CSRF-Token", adminCsrf).send({ decision: "APPROVED" });
    const second = await adminAgent
      .post(`/api/admin/social-metrics/${submissionId}/review`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ decision: "REJECTED" });
    expect(second.status).toBe(409);

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const matches = res.body.items.filter((n: { targetId: string }) => n.targetId === submissionId);
    expect(matches).toHaveLength(1);
    expect(matches[0].type).toBe("SOCIAL_METRICS_APPROVED");
  });

  it("prevents a duplicate notification under truly concurrent review requests on the same submission", async () => {
    const { creatorEmail, adminAgent, adminCsrf, submissionId } = await setupPendingSocialSubmission();

    const [first, second] = await Promise.all([
      adminAgent.post(`/api/admin/social-metrics/${submissionId}/review`).set("X-CSRF-Token", adminCsrf).send({ decision: "APPROVED" }),
      adminAgent.post(`/api/admin/social-metrics/${submissionId}/review`).set("X-CSRF-Token", adminCsrf).send({ decision: "REJECTED" }),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);

    const { agent: creatorLoginAgent } = await loginViaHttp(creatorEmail, DEFAULT_PASSWORD);
    const res = await listNotifications(creatorLoginAgent);
    const matches = res.body.items.filter((n: { type: string; targetId: string }) => n.targetId === submissionId);
    expect(matches).toHaveLength(1);
  });
});

describe("read/unread and ownership", () => {
  it("marks a single notification read, and it stops counting toward unreadCount", async () => {
    const admin = await createAdminDirectly();
    const brand = await createBrandDirectly();
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const created = await brandAgent
      .post("/api/brands/campaigns")
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Read Test Campaign", description: "A full description here.", objective: "Grow reach", targetPlatforms: ["X"] });
    const campaignId = created.body.campaign.id;
    await brandAgent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Post a thread", platform: "X" });
    await brandAgent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", brandCsrf).send({});

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    const before = await listNotifications(adminAgent);
    const target = before.body.items.find((n: { targetId: string }) => n.targetId === campaignId);
    expect(target.readAt).toBeNull();
    const unreadBefore = before.body.unreadCount;

    const readRes = await adminAgent.post(`/api/notifications/${target.id}/read`).set("X-CSRF-Token", adminCsrf).send({});
    expect(readRes.status).toBe(200);
    expect(readRes.body.notification.readAt).not.toBeNull();

    const after = await listNotifications(adminAgent);
    expect(after.body.unreadCount).toBe(unreadBefore - 1);
  });

  it("mark-all-read clears unreadCount to zero", async () => {
    const admin = await createAdminDirectly();
    const brand = await createBrandDirectly();
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const created = await brandAgent
      .post("/api/brands/campaigns")
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Read All Test Campaign", description: "A full description here.", objective: "Grow reach", targetPlatforms: ["X"] });
    const campaignId = created.body.campaign.id;
    await brandAgent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Post a thread", platform: "X" });
    await brandAgent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", brandCsrf).send({});

    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    const readAllRes = await adminAgent.post("/api/notifications/read-all").set("X-CSRF-Token", adminCsrf).send({});
    expect(readAllRes.status).toBe(200);

    const after = await listNotifications(adminAgent);
    expect(after.body.unreadCount).toBe(0);
  });

  it("cannot mark another user's notification as read (404)", async () => {
    const admin1 = await createAdminDirectly();
    const admin2 = await createAdminDirectly();
    const brand = await createBrandDirectly();
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const created = await brandAgent
      .post("/api/brands/campaigns")
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Isolation Test Campaign", description: "A full description here.", objective: "Grow reach", targetPlatforms: ["X"] });
    const campaignId = created.body.campaign.id;
    await brandAgent
      .post(`/api/brands/campaigns/${campaignId}/deliverables`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ title: "Post a thread", platform: "X" });
    await brandAgent.post(`/api/brands/campaigns/${campaignId}/submit`).set("X-CSRF-Token", brandCsrf).send({});

    const { agent: admin1Agent } = await loginViaHttp(admin1.email, admin1.password);
    const list1 = await listNotifications(admin1Agent);
    const notif1 = list1.body.items.find((n: { targetId: string }) => n.targetId === campaignId);

    const { agent: admin2Agent, csrfToken: admin2Csrf } = await loginViaHttp(admin2.email, admin2.password);
    const res = await admin2Agent.post(`/api/notifications/${notif1.id}/read`).set("X-CSRF-Token", admin2Csrf).send({});
    expect(res.status).toBe(404);
  });
});
