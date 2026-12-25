import { describe, expect, it } from "vitest";
import {
  createAdminDirectly,
  createBrandDirectly,
  getCreatorProfileId,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";
import { prisma } from "../src/db/prisma.js";

async function getOwnReferralCode(agent: Awaited<ReturnType<typeof registerCreatorViaHttp>>["agent"]) {
  const res = await agent.get("/api/creators/me/referrals");
  return res.body.referralCode as string;
}

describe("referral code generation", () => {
  it("gives every new creator a unique referral code on registration", async () => {
    const a = await registerCreatorViaHttp();
    const b = await registerCreatorViaHttp();

    const codeA = await getOwnReferralCode(a.agent);
    const codeB = await getOwnReferralCode(b.agent);

    expect(codeA).toBeTruthy();
    expect(codeB).toBeTruthy();
    expect(codeA).not.toBe(codeB);
  });
});

describe("referral redemption", () => {
  it("lets a creator redeem another creator's code and records the relationship both ways", async () => {
    const referrer = await registerCreatorViaHttp();
    const referred = await registerCreatorViaHttp();
    const code = await getOwnReferralCode(referrer.agent);

    const redeem = await referred.agent
      .post("/api/creators/me/referrals/redeem")
      .set("X-CSRF-Token", referred.csrfToken)
      .send({ code });
    expect(redeem.status).toBe(201);
    expect(redeem.body.referral.status).toBe("ACTIVE");

    const referredInfo = await referred.agent.get("/api/creators/me/referrals");
    expect(referredInfo.body.referredBy.referrer.displayName).toBe("Test Creator");

    const referrerInfo = await referrer.agent.get("/api/creators/me/referrals");
    expect(referrerInfo.body.referralsMade).toHaveLength(1);
  });

  it("accepts a redeemed code in any case (normalizes to uppercase)", async () => {
    const referrer = await registerCreatorViaHttp();
    const referred = await registerCreatorViaHttp();
    const code = await getOwnReferralCode(referrer.agent);

    const redeem = await referred.agent
      .post("/api/creators/me/referrals/redeem")
      .set("X-CSRF-Token", referred.csrfToken)
      .send({ code: code.toLowerCase() });
    expect(redeem.status).toBe(201);
  });

  it("rejects an unknown referral code", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/creators/me/referrals/redeem")
      .set("X-CSRF-Token", csrfToken)
      .send({ code: "NOTREAL1" });
    expect(res.status).toBe(404);
  });

  it("rejects a creator trying to refer themselves", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const code = await getOwnReferralCode(agent);
    const res = await agent
      .post("/api/creators/me/referrals/redeem")
      .set("X-CSRF-Token", csrfToken)
      .send({ code });
    expect(res.status).toBe(400);
  });

  it("rejects a creator who has already been attributed to a referrer", async () => {
    const referrerA = await registerCreatorViaHttp();
    const referrerB = await registerCreatorViaHttp();
    const referred = await registerCreatorViaHttp();

    const codeA = await getOwnReferralCode(referrerA.agent);
    const first = await referred.agent
      .post("/api/creators/me/referrals/redeem")
      .set("X-CSRF-Token", referred.csrfToken)
      .send({ code: codeA });
    expect(first.status).toBe(201);

    const codeB = await getOwnReferralCode(referrerB.agent);
    const second = await referred.agent
      .post("/api/creators/me/referrals/redeem")
      .set("X-CSRF-Token", referred.csrfToken)
      .send({ code: codeB });
    expect(second.status).toBe(409);
  });

  it("rejects a mutual-referral loop (B redeeming A's code after A already referred B)", async () => {
    const creatorA = await registerCreatorViaHttp();
    const creatorB = await registerCreatorViaHttp();

    const codeB = await getOwnReferralCode(creatorB.agent);
    const aRedeemsB = await creatorA.agent
      .post("/api/creators/me/referrals/redeem")
      .set("X-CSRF-Token", creatorA.csrfToken)
      .send({ code: codeB });
    expect(aRedeemsB.status).toBe(201); // B referred A

    const codeA = await getOwnReferralCode(creatorA.agent);
    const bRedeemsA = await creatorB.agent
      .post("/api/creators/me/referrals/redeem")
      .set("X-CSRF-Token", creatorB.csrfToken)
      .send({ code: codeA });
    expect(bRedeemsA.status).toBe(409);
  });

  it("resolves a concurrent double-redeem race without creating two referral rows", async () => {
    const referrer = await registerCreatorViaHttp();
    const referred = await registerCreatorViaHttp();
    const code = await getOwnReferralCode(referrer.agent);

    const [first, second] = await Promise.all([
      referred.agent.post("/api/creators/me/referrals/redeem").set("X-CSRF-Token", referred.csrfToken).send({ code }),
      referred.agent.post("/api/creators/me/referrals/redeem").set("X-CSRF-Token", referred.csrfToken).send({ code }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);

    const referredProfileId = await prisma.creatorProfile
      .findFirstOrThrow({ where: { user: { email: referred.email } } })
      .then((p) => p.id);
    const referrals = await prisma.creatorReferral.findMany({ where: { referredCreatorId: referredProfileId } });
    expect(referrals).toHaveLength(1);
  });

  it("rejects an unauthenticated redemption attempt", async () => {
    const { agent, csrfToken } = await makeAgent();
    const res = await agent.post("/api/creators/me/referrals/redeem").set("X-CSRF-Token", csrfToken).send({ code: "ANYTHING" });
    expect(res.status).toBe(401);
  });
});

describe("admin referral management", () => {
  async function makeActiveReferral() {
    const referrer = await registerCreatorViaHttp();
    const referred = await registerCreatorViaHttp();
    const code = await getOwnReferralCode(referrer.agent);
    const redeem = await referred.agent
      .post("/api/creators/me/referrals/redeem")
      .set("X-CSRF-Token", referred.csrfToken)
      .send({ code });
    return { referrer, referred, referralId: redeem.body.referral.id as string };
  }

  it("lets an admin list all referrals", async () => {
    await makeActiveReferral();
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);
    const res = await agent.get("/api/admin/referrals");
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThanOrEqual(1);
  });

  it("lets an admin revoke a referral with a reason", async () => {
    const { referralId } = await makeActiveReferral();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const revoke = await agent
      .post(`/api/admin/referrals/${referralId}/revoke`)
      .set("X-CSRF-Token", csrfToken)
      .send({ reason: "Suspected duplicate account" });
    expect(revoke.status).toBe(200);
    expect(revoke.body.referral.status).toBe("REVOKED");

    const stored = await prisma.creatorReferral.findUniqueOrThrow({ where: { id: referralId } });
    expect(stored.revokedReason).toBe("Suspected duplicate account");
  });

  it("rejects revoking the same referral twice", async () => {
    const { referralId } = await makeActiveReferral();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    await agent.post(`/api/admin/referrals/${referralId}/revoke`).set("X-CSRF-Token", csrfToken).send({});
    const second = await agent.post(`/api/admin/referrals/${referralId}/revoke`).set("X-CSRF-Token", csrfToken).send({});
    expect(second.status).toBe(409);
  });

  it("rejects a Creator or Brand trying to list/revoke referrals (admin-only)", async () => {
    const { referralId, referrer } = await makeActiveReferral();
    const creatorAttempt = await referrer.agent.get("/api/admin/referrals");
    expect(creatorAttempt.status).toBe(403);

    const brand = await createBrandDirectly();
    const { agent: brandAgent, csrfToken: brandCsrf } = await loginViaHttp(brand.email, brand.password);
    const brandAttempt = await brandAgent
      .post(`/api/admin/referrals/${referralId}/revoke`)
      .set("X-CSRF-Token", brandCsrf)
      .send({});
    expect(brandAttempt.status).toBe(403);
  });
});

describe("own referral info: brand referral credits (Phase 5)", () => {
  it("includes a brand that an admin attributed to this creator at invitation time", async () => {
    const { agent: creatorAgent, email: creatorEmail } = await registerCreatorViaHttp();
    const referrerCreatorId = await getCreatorProfileId(creatorEmail);

    const admin = await createAdminDirectly();
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    const invite = await adminAgent
      .post("/api/admin/brand-invitations")
      .set("X-CSRF-Token", adminCsrf)
      .send({
        email: "brand-credit@example.com",
        companyName: "Credited Brand Co",
        contactName: "Rep",
        referredByCreatorId: referrerCreatorId,
      });
    expect(invite.status).toBe(201);

    const { agent: brandAgent, csrfToken: brandCsrf } = await makeAgent();
    const accept = await brandAgent
      .post(`/api/auth/brand-invitations/${invite.body.rawToken}/accept`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ password: "Sup3rSecret!1" });
    expect(accept.status).toBe(201);

    const info = await creatorAgent.get("/api/creators/me/referrals");
    expect(info.status).toBe(200);
    expect(info.body.brandReferrals).toHaveLength(1);
    expect(info.body.brandReferrals[0].companyName).toBe("Credited Brand Co");
  });

  it("never includes a brand that wasn't attributed to this creator", async () => {
    const { agent: creatorAgent } = await registerCreatorViaHttp();
    await createBrandDirectly(undefined, "Unrelated Brand Co");

    const info = await creatorAgent.get("/api/creators/me/referrals");
    expect(info.status).toBe(200);
    expect(info.body.brandReferrals).toEqual([]);
  });
});
