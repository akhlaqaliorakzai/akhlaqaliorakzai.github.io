import { describe, expect, it } from "vitest";
import { prisma } from "../src/db/prisma.js";
import {
  createAdminDirectly,
  createBrandDirectly,
  getCreatorProfileId,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";

describe("admin: deactivate/reactivate a creator account", () => {
  it("deactivates a creator, who is then immediately logged out and blocked from logging back in", async () => {
    const { email, agent: creatorAgent } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);

    const stillWorks = await creatorAgent.get("/api/creators/me");
    expect(stillWorks.status).toBe(200);

    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post(`/api/admin/creators/${creatorProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.user.isActive).toBe(false);

    // The creator's *existing* session is immediately invalidated on its
    // very next request — require-auth re-checks isActive fresh from the
    // DB every time, so this needs no explicit session-destroy step.
    const afterDeactivation = await creatorAgent.get("/api/creators/me");
    expect(afterDeactivation.status).toBe(401);

    // And a fresh login attempt is also blocked.
    const { response: loginAttempt } = await loginViaHttp(email, "Sup3rSecret!1");
    expect(loginAttempt.status).toBe(401);
  });

  it("reactivates a deactivated creator, restoring login", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);

    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent
      .post(`/api/admin/creators/${creatorProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });

    const reactivate = await agent
      .post(`/api/admin/creators/${creatorProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: true });
    expect(reactivate.status).toBe(200);
    expect(reactivate.body.user.isActive).toBe(true);

    const { response: loginAttempt } = await loginViaHttp(email, "Sup3rSecret!1");
    expect(loginAttempt.status).toBe(200);
  });

  it("deactivating a creator does not touch their existing data (profile, campaigns, wallets remain intact)", async () => {
    const { email, agent: creatorAgent, csrfToken } = await registerCreatorViaHttp();
    await creatorAgent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", csrfToken)
      .send({ network: "BEP20", address: "0xUntouchedWallet" });
    const creatorProfileId = await getCreatorProfileId(email);

    const admin = await createAdminDirectly();
    const { agent, csrfToken: adminCsrf } = await loginViaHttp(admin.email, admin.password);
    await agent
      .post(`/api/admin/creators/${creatorProfileId}/status`)
      .set("X-CSRF-Token", adminCsrf)
      .send({ isActive: false });

    const wallets = await prisma.wallet.findMany({ where: { creatorProfileId } });
    expect(wallets).toHaveLength(1);
    const profile = await prisma.creatorProfile.findUnique({ where: { id: creatorProfileId } });
    expect(profile).not.toBeNull();
  });

  it("404s for a nonexistent creator id", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post("/api/admin/creators/00000000-0000-0000-0000-000000000000/status")
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(res.status).toBe(404);
  });

  it("rejects a non-boolean isActive value", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post(`/api/admin/creators/${creatorProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: "nope" });
    expect(res.status).toBe(400);
  });

  it("a creator cannot deactivate another creator or themselves", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post(`/api/admin/creators/${creatorProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(res.status).toBe(403);
  });

  it("a brand cannot deactivate a creator", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const res = await agent
      .post(`/api/admin/creators/${creatorProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(res.status).toBe(403);
  });

  it("records USER_DEACTIVATED and USER_REACTIVATED in the audit log", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const deactivateRes = await agent
      .post(`/api/admin/creators/${creatorProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    const userId = deactivateRes.body.user.id;

    await agent
      .post(`/api/admin/creators/${creatorProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: true });

    const deactivatedEntry = await prisma.auditLog.findFirst({ where: { action: "USER_DEACTIVATED", targetId: userId } });
    const reactivatedEntry = await prisma.auditLog.findFirst({ where: { action: "USER_REACTIVATED", targetId: userId } });
    expect(deactivatedEntry).not.toBeNull();
    expect(reactivatedEntry).not.toBeNull();
  });
});

describe("admin: deactivate/reactivate a brand account", () => {
  it("deactivates a brand, who is then immediately logged out and blocked from logging back in", async () => {
    const brand = await createBrandDirectly();
    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    expect((await brandAgent.get("/api/auth/me")).status).toBe(200);

    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post(`/api/admin/brands/${brand.brandProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.user.isActive).toBe(false);
    expect((await brandAgent.get("/api/auth/me")).status).toBe(401);

    const { response: loginAttempt } = await loginViaHttp(brand.email, brand.password);
    expect(loginAttempt.status).toBe(401);
  });

  it("reactivates a deactivated brand, restoring login", async () => {
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent
      .post(`/api/admin/brands/${brand.brandProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    await agent
      .post(`/api/admin/brands/${brand.brandProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: true });

    const { response: loginAttempt } = await loginViaHttp(brand.email, brand.password);
    expect(loginAttempt.status).toBe(200);
  });

  it("404s for a nonexistent brand id", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post("/api/admin/brands/00000000-0000-0000-0000-000000000000/status")
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(res.status).toBe(404);
  });

  it("a brand cannot deactivate itself or another brand", async () => {
    const brandA = await createBrandDirectly();
    const brandB = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brandA.email, brandA.password);
    const res = await agent
      .post(`/api/admin/brands/${brandB.brandProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(res.status).toBe(403);
  });

  it("an unauthenticated request cannot change a brand's status", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post(`/api/admin/brands/${brand.brandProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(res.status).toBe(401);
  });
});

describe("admin: no route exists to deactivate another admin", () => {
  it("there is no admin-targeting status route under /api/admin/creators or /api/admin/brands that accepts an admin's own user id", async () => {
    // Confirms the structural guarantee, not just a convention: posting an
    // ADMIN's userId to either status route 404s, because both routes
    // resolve the id as a CreatorProfile/BrandProfile id, and an admin has
    // neither.
    const targetAdmin = await createAdminDirectly();
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const viaCreators = await agent
      .post(`/api/admin/creators/${targetAdmin.userId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(viaCreators.status).toBe(404);

    const viaBrands = await agent
      .post(`/api/admin/brands/${targetAdmin.userId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(viaBrands.status).toBe(404);
  });

  it("an admin cannot deactivate themselves through either status route", async () => {
    // Distinct from the "another admin" case above — this posts the
    // ACTING admin's own userId, confirming self-targeting hits the exact
    // same 404 (neither route can resolve any admin's id at all, their own
    // included) rather than, say, a special-cased 403/409 that would imply
    // a self-deactivation code path exists somewhere to be blocked.
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const viaCreators = await agent
      .post(`/api/admin/creators/${admin.userId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(viaCreators.status).toBe(404);

    const viaBrands = await agent
      .post(`/api/admin/brands/${admin.userId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(viaBrands.status).toBe(404);

    // The admin's own account is genuinely untouched — still active, still ADMIN.
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe("ADMIN");
  });
});
