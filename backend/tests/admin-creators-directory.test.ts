import { describe, expect, it } from "vitest";
import {
  createActiveCampaignDirectly,
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";
import { prisma } from "../src/db/prisma.js";

async function adminSession() {
  const admin = await createAdminDirectly();
  return loginViaHttp(admin.email, admin.password);
}

describe("GET /api/admin/creators/search", () => {
  it("rejects unauthenticated access", async () => {
    const { agent } = await makeAgent();
    const res = await agent.get("/api/admin/creators/search");
    expect(res.status).toBe(401);
  });

  it("rejects non-admin roles", async () => {
    const { agent: creatorAgent } = await registerCreatorViaHttp();
    const creatorRes = await creatorAgent.get("/api/admin/creators/search");
    expect(creatorRes.status).toBe(403);

    const brand = await createBrandDirectly();
    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    const brandRes = await brandAgent.get("/api/admin/creators/search");
    expect(brandRes.status).toBe(403);
  });

  it("finds a creator by display name (case-insensitive, partial)", async () => {
    const { agent } = await adminSession();
    await registerCreatorViaHttp({ name: "Zelda Search Target" });

    const res = await agent.get("/api/admin/creators/search").query({ search: "zelda search" });
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    expect(res.body.items.some((c: { displayName: string }) => c.displayName === "Zelda Search Target")).toBe(true);
  });

  it("finds a creator by email", async () => {
    const { agent } = await adminSession();
    const { email } = await registerCreatorViaHttp({ email: `findme-${Date.now()}@example.com` });

    const res = await agent.get("/api/admin/creators/search").query({ search: email });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
  });

  it("filters by countryRegion", async () => {
    const { agent } = await adminSession();
    const suffix = Date.now().toString();
    await registerCreatorViaHttp({ countryRegion: `Narnia-${suffix}` });
    await registerCreatorViaHttp({ countryRegion: "Canada" });

    const res = await agent.get("/api/admin/creators/search").query({ countryRegion: `Narnia-${suffix}` });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].countryRegion).toBe(`Narnia-${suffix}`);
  });

  it("filters by platform", async () => {
    const { agent } = await adminSession();
    const { agent: creatorAgent, csrfToken, email } = await registerCreatorViaHttp();
    await creatorAgent
      .put("/api/creators/me/social-accounts/YOUTUBE")
      .set("X-CSRF-Token", csrfToken)
      .send({ profileUrl: "https://www.youtube.com/@platformfilter" });

    const res = await agent.get("/api/admin/creators/search").query({ platform: "YOUTUBE", search: email });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
  });

  it("filters by verificationStatus", async () => {
    const { agent } = await adminSession();
    const { email } = await registerCreatorViaHttp();

    const matchX = await agent.get("/api/admin/creators/search").query({
      verificationStatus: "PROFILE_SUBMITTED",
      search: email,
    });
    expect(matchX.status).toBe(200);
    expect(matchX.body.items).toHaveLength(1);

    const matchNone = await agent.get("/api/admin/creators/search").query({
      verificationStatus: "OWNERSHIP_VERIFIED",
      search: email,
    });
    expect(matchNone.body.items).toHaveLength(0);
  });

  it("paginates results", async () => {
    const { agent } = await adminSession();
    const suffix = Math.random().toString(36).slice(2);
    for (let i = 0; i < 3; i++) {
      await registerCreatorViaHttp({ name: `Page Test ${suffix} ${i}` });
    }

    const res = await agent.get("/api/admin/creators/search").query({ search: `Page Test ${suffix}`, pageSize: 2, page: 1 });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.total).toBe(3);
    expect(res.body.totalPages).toBe(2);
    expect(res.body.page).toBe(1);
    expect(res.body.pageSize).toBe(2);

    const page2 = await agent.get("/api/admin/creators/search").query({ search: `Page Test ${suffix}`, pageSize: 2, page: 2 });
    expect(page2.body.items).toHaveLength(1);
  });

  it("never fabricates an engagement/score field on a returned creator", async () => {
    const { agent } = await adminSession();
    const { email } = await registerCreatorViaHttp();

    const res = await agent.get("/api/admin/creators/search").query({ search: email });
    const creator = res.body.items[0];
    expect(creator).not.toHaveProperty("engagementScore");
    expect(creator).not.toHaveProperty("score");
    expect(creator).not.toHaveProperty("rank");
  });
});

describe("GET /api/admin/creators (legacy, unpaginated) — unchanged regression guard", () => {
  it("still returns a flat { creators: [...] } shape with no pagination wrapper", async () => {
    const { agent } = await adminSession();
    await registerCreatorViaHttp();

    const res = await agent.get("/api/admin/creators");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.creators)).toBe(true);
    expect(res.body.items).toBeUndefined();
    expect(res.body.total).toBeUndefined();
  });

  it("still rejects non-admins the same way", async () => {
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/admin/creators");
    expect(res.status).toBe(403);
  });
});

describe("GET /api/admin/creators/:id", () => {
  it("rejects unauthenticated access", async () => {
    const { agent } = await makeAgent();
    const res = await agent.get("/api/admin/creators/some-id");
    expect(res.status).toBe(401);
  });

  it("rejects non-admin roles", async () => {
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/admin/creators/some-id");
    expect(res.status).toBe(403);
  });

  it("404s for a nonexistent creator id", async () => {
    const { agent } = await adminSession();
    const res = await agent.get("/api/admin/creators/00000000-0000-0000-0000-000000000000");
    expect(res.status).toBe(404);
  });

  it("returns profile, social accounts with metric history, referral info, and campaign participation", async () => {
    const { agent } = await adminSession();
    const { agent: creatorAgent, csrfToken, email } = await registerCreatorViaHttp();

    await creatorAgent
      .put("/api/creators/me/social-accounts/YOUTUBE")
      .set("X-CSRF-Token", csrfToken)
      .send({ profileUrl: "https://www.youtube.com/@detailtest" });
    await creatorAgent
      .post("/api/creators/me/social-accounts/YOUTUBE/metrics")
      .set("X-CSRF-Token", csrfToken)
      .send({ followerCount: 42 });

    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const campaign = await createActiveCampaignDirectly(brand.brandProfileId, admin.userId);

    const user = await prisma.user.findUniqueOrThrow({ where: { email }, include: { creatorProfile: true } });
    const creatorProfileId = user.creatorProfile!.id;

    await prisma.campaignParticipant.create({
      data: {
        campaignId: campaign.id,
        creatorProfileId,
        status: "ACTIVE",
        addedByUserId: admin.userId,
      },
    });

    const res = await agent.get(`/api/admin/creators/${creatorProfileId}`);
    expect(res.status).toBe(200);
    expect(res.body.creator.id).toBe(creatorProfileId);
    expect(res.body.creator.user.email).toBe(email);

    const youtubeAccount = res.body.creator.socialAccounts.find((a: { platform: string }) => a.platform === "YOUTUBE");
    expect(youtubeAccount).toBeDefined();
    expect(youtubeAccount.metricSubmissions).toHaveLength(1);
    expect(youtubeAccount.metricSubmissions[0].followerCount).toBe(42);

    expect(res.body.referralInfo).toHaveProperty("referralCode");
    expect(res.body.participations).toHaveLength(1);
    expect(res.body.participations[0].campaign.id).toBe(campaign.id);
  });

  it("never returns a password hash or raw session data for the inspected creator", async () => {
    const { agent } = await adminSession();
    const { email } = await registerCreatorViaHttp();
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, include: { creatorProfile: true } });

    const res = await agent.get(`/api/admin/creators/${user.creatorProfile!.id}`);
    expect(res.body.creator.user).not.toHaveProperty("passwordHash");
    expect(res.body.creator.user).not.toHaveProperty("password");
  });
});
