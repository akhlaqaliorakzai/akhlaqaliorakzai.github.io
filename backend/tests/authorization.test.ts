import { describe, expect, it } from "vitest";
import { prisma } from "../src/db/prisma.js";
import {
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";

describe("unauthenticated access", () => {
  it("rejects unauthenticated requests to every protected area", async () => {
    const { agent } = await makeAgent();
    const creator = await agent.get("/api/creators/me");
    const brand = await agent.get("/api/brands/me");
    const admin = await agent.get("/api/admin/creators");

    expect(creator.status).toBe(401);
    expect(brand.status).toBe(401);
    expect(admin.status).toBe(401);
  });
});

describe("creator role boundaries", () => {
  it("can access its own creator endpoint", async () => {
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/creators/me");
    expect(res.status).toBe(200);
  });

  it("cannot access brand endpoints", async () => {
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/brands/me");
    expect(res.status).toBe(403);
  });

  it("cannot access admin endpoints", async () => {
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/admin/creators");
    expect(res.status).toBe(403);
  });

  it("cannot change its own role via the profile update endpoint", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();

    await agent
      .patch("/api/creators/me")
      .set("X-CSRF-Token", csrfToken)
      .send({ displayName: "New Name", role: "ADMIN" });

    const me = await agent.get("/api/auth/me");
    expect(me.body.user.role).toBe("CREATOR");
  });
});

describe("brand role boundaries", () => {
  it("can access its own brand endpoint", async () => {
    const brand = await createBrandDirectly();
    const { agent } = await loginViaHttp(brand.email, brand.password);
    const res = await agent.get("/api/brands/me");
    expect(res.status).toBe(200);
  });

  it("cannot access creator-private endpoints", async () => {
    const brand = await createBrandDirectly();
    const { agent } = await loginViaHttp(brand.email, brand.password);
    const res = await agent.get("/api/creators/me");
    expect(res.status).toBe(403);
  });

  it("cannot access admin endpoints", async () => {
    const brand = await createBrandDirectly();
    const { agent } = await loginViaHttp(brand.email, brand.password);
    const res = await agent.get("/api/admin/brands");
    expect(res.status).toBe(403);
  });

  it("cannot reach another brand's record — no cross-brand route exists, enforced by the admin-only role gate", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const brandBProfile = await prisma.brandProfile.findUniqueOrThrow({
      where: { userId: brandB.userId },
    });

    const { agent } = await loginViaHttp(brandA.email, brandA.password);
    // The only route that can look up a brand by id is admin-only.
    const res = await agent.get(`/api/admin/brands/${brandBProfile.id}`);
    expect(res.status).toBe(403);
  });

  it("cannot change its own role via the profile update endpoint", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    await agent
      .patch("/api/brands/me")
      .set("X-CSRF-Token", csrfToken)
      .send({ companyName: "New Co", role: "ADMIN" });

    const me = await agent.get("/api/auth/me");
    expect(me.body.user.role).toBe("BRAND");
  });

  it("persists a profile update and reflects it on the next read (Phase 1 frontend now depends on this round-trip)", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const patch = await agent
      .patch("/api/brands/me")
      .set("X-CSRF-Token", csrfToken)
      .send({ companyName: "Renamed Co", contactName: "New Contact", websiteUrl: "https://renamed.example.com" });
    expect(patch.status).toBe(200);
    expect(patch.body.profile.companyName).toBe("Renamed Co");

    const read = await agent.get("/api/brands/me");
    expect(read.status).toBe(200);
    expect(read.body.profile.companyName).toBe("Renamed Co");
    expect(read.body.profile.contactName).toBe("New Contact");
    expect(read.body.profile.websiteUrl).toBe("https://renamed.example.com");
  });

  it("rejects an invalid websiteUrl on the profile update endpoint", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);

    const res = await agent
      .patch("/api/brands/me")
      .set("X-CSRF-Token", csrfToken)
      .send({ websiteUrl: "not-a-url" });
    expect(res.status).toBe(400);
  });
});

describe("creator-to-creator isolation", () => {
  it("creator A cannot reach creator B's private record — no cross-creator route exists, enforced by the admin-only role gate", async () => {
    const { email: emailA } = await registerCreatorViaHttp();
    const { email: emailB } = await registerCreatorViaHttp();

    const userA = await prisma.user.findUniqueOrThrow({ where: { email: emailA } });
    const userB = await prisma.user.findUniqueOrThrow({ where: { email: emailB } });
    const creatorBProfile = await prisma.creatorProfile.findUniqueOrThrow({
      where: { userId: userB.id },
    });

    const { agent } = await loginViaHttp(userA.email, "Sup3rSecret!1");
    const res = await agent.get(`/api/admin/creators/${creatorBProfile.id}`);
    expect(res.status).toBe(403);
  });
});

describe("admin role", () => {
  it("can list creators and brands", async () => {
    await registerCreatorViaHttp();
    await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);

    const creators = await agent.get("/api/admin/creators");
    const brands = await agent.get("/api/admin/brands");

    expect(creators.status).toBe(200);
    expect(Array.isArray(creators.body.creators)).toBe(true);
    expect(brands.status).toBe(200);
    expect(Array.isArray(brands.body.brands)).toBe(true);
  });

  it("cannot access creator-only or brand-only endpoints (admin is not creator/brand)", async () => {
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);

    const creator = await agent.get("/api/creators/me");
    const brand = await agent.get("/api/brands/me");

    expect(creator.status).toBe(403);
    expect(brand.status).toBe(403);
  });

  it("cannot escalate or change its own role via its one self-service account endpoint (change-password) — mirrors the creator/brand role-escalation tests above, using the only account-update endpoint an admin actually has", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: admin.password, newPassword: "NewSup3rSecret!2", role: "CREATOR" });
    expect(res.status).toBe(200);

    const me = await agent.get("/api/auth/me");
    expect(me.body.user.role).toBe("ADMIN");
  });
});
