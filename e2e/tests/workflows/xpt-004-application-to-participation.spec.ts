import { test, expect } from "../../fixtures/base.fixture";
import {
  apiContextFor,
  getOwnBrandProfile,
  getOwnCreatorProfile,
  adminCreateCampaignDirect,
  creatorApply,
  adminDecideApplication,
  apiGet,
  apiPost,
  e2eTag,
} from "../../helpers/api";

test.describe.serial("XPT-004: Creator application -> Admin acceptance -> participation (E2E Task 3)", () => {
  let campaignId: string;
  let applicationId: string;
  let creatorAProfileId: string;

  test.beforeAll(async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const campaign = await adminCreateCampaignDirect(admin, brand.id, e2eTag("XPT004 Campaign"));
    campaignId = campaign.id;
    await admin.dispose();
    await brandA.dispose();

    const creatorA = await apiContextFor("creatorA");
    creatorAProfileId = (await getOwnCreatorProfile(creatorA)).id;
    await creatorA.dispose();
  });

  test("Creator A discovers the active campaign and applies", async () => {
    const creatorA = await apiContextFor("creatorA");
    const apply = await creatorApply(creatorA, campaignId);
    expect(apply.status).toBe(201);
    expect(apply.body?.application.status).toBe("PENDING");
    applicationId = apply.body!.application.id;

    const { body } = await apiGet<{ applications: Array<{ id: string; status: string }> }>(
      creatorA,
      "/api/creators/campaigns/applications/mine",
    );
    expect(body?.applications.some((a) => a.id === applicationId && a.status === "PENDING")).toBe(true);
    await creatorA.dispose();
  });

  test("Admin sees the pending application", async () => {
    const admin = await apiContextFor("admin");
    const { body } = await apiGet<{ items: Array<{ id: string }> }>(
      admin,
      `/api/admin/campaigns/applications/list?campaignId=${campaignId}&status=PENDING`,
    );
    expect(body?.items.some((a) => a.id === applicationId)).toBe(true);
    await admin.dispose();
  });

  test("Admin accepts the application, which creates the participant relationship", async () => {
    const admin = await apiContextFor("admin");
    const decision = await adminDecideApplication(admin, applicationId, "ACCEPTED");
    expect(decision.status).toBe(200);
    expect(decision.body?.application.status).toBe("ACCEPTED");

    const { body } = await apiGet<{ participants: Array<{ creatorProfile: { id: string } }> }>(
      admin,
      `/api/admin/campaigns/${campaignId}/participants`,
    );
    expect(body?.participants.some((p) => p.creatorProfile.id === creatorAProfileId)).toBe(true);
    await admin.dispose();
  });

  test("Creator A sees the accepted participation under My Campaigns", async () => {
    const creatorA = await apiContextFor("creatorA");
    const { body } = await apiGet<{ participations: Array<{ campaignId: string; status: string }> }>(
      creatorA,
      "/api/creators/campaigns/participations/mine",
    );
    expect(body?.participations.some((p) => p.campaignId === campaignId && p.status === "ACTIVE")).toBe(true);
    await creatorA.dispose();
  });

  test("Creator A cannot apply to the same campaign again (status-independent unique constraint)", async () => {
    const creatorA = await apiContextFor("creatorA");
    const reapply = await creatorApply(creatorA, campaignId);
    expect(reapply.status).toBe(409);
    await creatorA.dispose();
  });

  test("Creator B cannot read or act on Creator A's application via its id", async () => {
    const creatorB = await apiContextFor("creatorB");
    // There is no "/applications/:id" GET for a creator at all — the only
    // creator-facing read is the owner-scoped "applications/mine" list, so
    // the real test of cross-creator isolation here is that Creator B's own
    // list never contains Creator A's application id.
    const { body } = await apiGet<{ applications: Array<{ id: string }> }>(
      creatorB,
      "/api/creators/campaigns/applications/mine",
    );
    expect(body?.applications.some((a) => a.id === applicationId)).toBe(false);
    // And withdrawing someone else's application id must fail.
    const withdraw = await apiPost(creatorB, `/api/creators/campaigns/applications/${applicationId}/withdraw`);
    expect([403, 404]).toContain(withdraw.status);
    await creatorB.dispose();
  });
});

test.describe.serial("XPT-004 rejection variant: Admin rejection never creates a participant", () => {
  let campaignId: string;
  let applicationId: string;

  test.beforeAll(async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const campaign = await adminCreateCampaignDirect(admin, brand.id, e2eTag("XPT004-reject Campaign"));
    campaignId = campaign.id;
    await admin.dispose();
    await brandA.dispose();

    const creatorB = await apiContextFor("creatorB");
    const apply = await creatorApply(creatorB, campaignId);
    applicationId = apply.body!.application.id;
    await creatorB.dispose();
  });

  test("Admin rejects the application and no participant is created", async () => {
    const admin = await apiContextFor("admin");
    const decision = await adminDecideApplication(admin, applicationId, "REJECTED");
    expect(decision.status).toBe(200);
    expect(decision.body?.application.status).toBe("REJECTED");

    const { body } = await apiGet<{ participants: unknown[] }>(admin, `/api/admin/campaigns/${campaignId}/participants`);
    expect(body?.participants.length).toBe(0);
    await admin.dispose();
  });

  test("rejected Creator B cannot reapply to the same campaign", async () => {
    const creatorB = await apiContextFor("creatorB");
    const reapply = await creatorApply(creatorB, campaignId);
    expect(reapply.status).toBe(409);
    await creatorB.dispose();
  });
});

test.describe.serial("Defect B: participant limit enforced end-to-end through the real Admin API (E2E Task 4)", () => {
  // This is a *non-racing*, real-stack confirmation that the business rule
  // itself is reachable and enforced through the actual authenticated API —
  // it deliberately does NOT attempt to reproduce the exact concurrent race
  // here. A genuine, reliable concurrency reproduction needs two requests
  // to overlap at the exact moment they reach the database transaction;
  // Playwright driving a real browser/HTTP round-trip adds enough latency
  // variance that such a test would be far less deterministic than a
  // direct backend integration test. The authoritative, repeatedly-run-
  // stable concurrency proof lives in
  // backend/tests/participant-limit-concurrency.test.ts (direct Prisma
  // verification of the final participant count under two genuinely
  // overlapping HTTP requests) — this E2E test complements it by proving
  // the *same* rule is live end-to-end, not duplicating the race itself.
  let campaignId: string;
  let firstApplicationId: string;
  let secondApplicationId: string;

  test.beforeAll(async () => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    await brandA.dispose();

    const { body } = await apiPost<{ campaign: { id: string } }>(admin, "/api/admin/campaigns", {
      brandId: brand.id,
      title: e2eTag("Defect-B participant-limit campaign"),
      description: e2eTag("Participant limit end-to-end check"),
      objective: "Confirm the limit is enforced live",
      status: "ACTIVE",
      participantLimit: 1,
    });
    campaignId = body!.campaign.id;

    const creatorA = await apiContextFor("creatorA");
    const applyA = await creatorApply(creatorA, campaignId);
    firstApplicationId = applyA.body!.application.id;
    await creatorA.dispose();

    const creatorB = await apiContextFor("creatorB");
    const applyB = await creatorApply(creatorB, campaignId);
    secondApplicationId = applyB.body!.application.id;
    await creatorB.dispose();

    await admin.dispose();
  });

  test("accepting the first application succeeds (below the limit)", async () => {
    const admin = await apiContextFor("admin");
    const decision = await adminDecideApplication(admin, firstApplicationId, "ACCEPTED");
    expect(decision.status).toBe(200);
    await admin.dispose();
  });

  test("accepting the second application is rejected once the limit is reached, and the persisted participant count stays at 1", async () => {
    const admin = await apiContextFor("admin");
    const decision = await adminDecideApplication(admin, secondApplicationId, "ACCEPTED");
    expect(decision.status).toBe(409);

    const { body } = await apiGet<{ participants: unknown[] }>(admin, `/api/admin/campaigns/${campaignId}/participants`);
    expect(body?.participants.length).toBe(1);
    await admin.dispose();
  });
});
