import { test, expect } from "../../fixtures/base.fixture";
import {
  apiContextFor,
  getOwnBrandProfile,
  getOwnCreatorProfile,
  adminCreateCampaignDirect,
  adminAddDeliverable,
  creatorApply,
  adminDecideApplication,
  creatorSubmit,
  adminCreateCreatorPayment,
  apiGet,
  apiPatch,
  e2eTag,
} from "../../helpers/api";

test.describe.serial("Creator A <-> Creator B tenant isolation, via direct API requests (E2E Task 3, Phase I)", () => {
  let campaignId: string;
  let deliverableId: string;
  let creatorAApplicationId: string;
  let creatorASubmissionId: string;
  let creatorAPaymentId: string;

  test.beforeAll(async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const campaign = await adminCreateCampaignDirect(admin, brand.id, e2eTag("Creator Isolation Campaign"));
    campaignId = campaign.id;
    deliverableId = (await adminAddDeliverable(admin, campaignId, "Isolation deliverable")).id;
    await brandA.dispose();

    const creatorA = await apiContextFor("creatorA");
    const apply = await creatorApply(creatorA, campaignId);
    creatorAApplicationId = apply.body!.application.id;
    await creatorA.dispose();

    await adminDecideApplication(admin, creatorAApplicationId, "ACCEPTED");

    const creatorA2 = await apiContextFor("creatorA");
    const submit = await creatorSubmit(creatorA2, campaignId, deliverableId);
    creatorASubmissionId = submit.body!.submission.id;
    const creatorAProfileId = (await getOwnCreatorProfile(creatorA2)).id;
    await creatorA2.dispose();

    const payment = await adminCreateCreatorPayment(admin, creatorAProfileId, 10_00);
    creatorAPaymentId = payment.id;
    await admin.dispose();
  });

  test("Creator B cannot access Creator A's profile via any own-profile-shaped request", async () => {
    // There is no "/creators/:id" route reachable by the CREATOR role at
    // all (only "/creators/me") — the real test is that Creator B's own
    // "/me" never returns Creator A's data regardless of what's requested.
    const creatorB = await apiContextFor("creatorB");
    const { body } = await apiGet<{ profile: { id: string } }>(creatorB, "/api/creators/me");
    const creatorA = await apiContextFor("creatorA");
    const { body: aBody } = await apiGet<{ profile: { id: string } }>(creatorA, "/api/creators/me");
    expect(body?.profile.id).not.toBe(aBody?.profile.id);
    await creatorB.dispose();
    await creatorA.dispose();
  });

  test("Creator B cannot modify Creator A's profile — PATCH only ever targets the session's own profile", async () => {
    const creatorB = await apiContextFor("creatorB");
    await apiPatch(creatorB, "/api/creators/me", { bio: "Hijacked by Creator B" });

    const creatorA = await apiContextFor("creatorA");
    const { body } = await apiGet<{ profile: { bio: string } }>(creatorA, "/api/creators/me");
    expect(body?.profile.bio).not.toBe("Hijacked by Creator B");
    await creatorB.dispose();
    await creatorA.dispose();
  });

  test("Creator B's own application list never contains Creator A's application", async () => {
    const creatorB = await apiContextFor("creatorB");
    const { body } = await apiGet<{ applications: Array<{ id: string }> }>(
      creatorB,
      "/api/creators/campaigns/applications/mine",
    );
    expect(body?.applications.some((a) => a.id === creatorAApplicationId)).toBe(false);
    await creatorB.dispose();
  });

  test("Creator B's own participations list never contains Creator A's participant record", async () => {
    const creatorB = await apiContextFor("creatorB");
    const { body } = await apiGet<{ participations: Array<{ campaignId: string }> }>(
      creatorB,
      "/api/creators/campaigns/participations/mine",
    );
    expect(body?.participations.some((p) => p.campaignId === campaignId)).toBe(false);
    await creatorB.dispose();
  });

  test("Creator B cannot read Creator A's private submission by direct id substitution", async () => {
    const creatorB = await apiContextFor("creatorB");
    const { status, body } = await apiGet(creatorB, `/api/creators/campaigns/submissions/${creatorASubmissionId}`);
    expect([403, 404]).toContain(status);
    expect(JSON.stringify(body)).not.toContain(creatorASubmissionId);
    await creatorB.dispose();
  });

  test("Creator B cannot submit against Creator A's participant record on this campaign (never became a participant)", async () => {
    const creatorB = await apiContextFor("creatorB");
    const submit = await creatorSubmit(creatorB, campaignId, deliverableId);
    expect(submit.status).toBe(403);
    await creatorB.dispose();
  });

  test("Creator B cannot see Creator A's payment/earnings record", async () => {
    const creatorB = await apiContextFor("creatorB");
    const { body } = await apiGet<{ payments: Array<{ id: string }> }>(creatorB, "/api/creators/me/payments");
    expect(body?.payments.some((p) => p.id === creatorAPaymentId)).toBe(false);
    await creatorB.dispose();
  });

  test("Creator A's own records remain fully accessible to Creator A throughout", async () => {
    const creatorA = await apiContextFor("creatorA");
    const [profile, applications, payments] = await Promise.all([
      apiGet(creatorA, "/api/creators/me"),
      apiGet<{ applications: Array<{ id: string }> }>(creatorA, "/api/creators/campaigns/applications/mine"),
      apiGet<{ payments: Array<{ id: string }> }>(creatorA, "/api/creators/me/payments"),
    ]);
    expect(profile.status).toBe(200);
    expect(applications.body?.applications.some((a) => a.id === creatorAApplicationId)).toBe(true);
    expect(payments.body?.payments.some((p) => p.id === creatorAPaymentId)).toBe(true);
    await creatorA.dispose();
  });
});
