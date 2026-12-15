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

async function createInvitationAsAdmin(
  overrides: { email?: string; referredByCreatorId?: string } = {},
) {
  const admin = await createAdminDirectly();
  const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

  const res = await agent
    .post("/api/admin/brand-invitations")
    .set("X-CSRF-Token", csrfToken)
    .send({
      email: overrides.email ?? "brand-rep@example.com",
      companyName: "Acme Co",
      contactName: "Alex Rep",
      ...(overrides.referredByCreatorId ? { referredByCreatorId: overrides.referredByCreatorId } : {}),
    });

  return { admin, response: res, rawToken: res.body.rawToken as string };
}

describe("brand invitations: creation", () => {
  it("only an admin can create an invitation", async () => {
    const { response } = await createInvitationAsAdmin();
    expect(response.status).toBe(201);
    expect(response.body.rawToken).toBeTruthy();
  });

  it("a creator cannot create an invitation", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/admin/brand-invitations")
      .set("X-CSRF-Token", csrfToken)
      .send({ email: "x@example.com", companyName: "Acme", contactName: "A" });
    expect(res.status).toBe(403);
  });

  it("a brand cannot create an invitation", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const res = await agent
      .post("/api/admin/brand-invitations")
      .set("X-CSRF-Token", csrfToken)
      .send({ email: "x@example.com", companyName: "Acme", contactName: "A" });
    expect(res.status).toBe(403);
  });

  it("an unauthenticated request cannot create an invitation", async () => {
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post("/api/admin/brand-invitations")
      .set("X-CSRF-Token", csrfToken)
      .send({ email: "x@example.com", companyName: "Acme", contactName: "A" });
    expect(res.status).toBe(401);
  });

  it("never returns the token hash anywhere in the invitation list", async () => {
    await createInvitationAsAdmin();
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);
    const res = await agent.get("/api/admin/brand-invitations");
    expect(res.status).toBe(200);
    for (const invitation of res.body.invitations) {
      expect(invitation.tokenHash).toBeUndefined();
    }
  });
});

describe("brand invitations: acceptance", () => {
  it("accepts a valid invitation and creates a BRAND account", async () => {
    const { rawToken } = await createInvitationAsAdmin({ email: "newbrand@example.com" });
    const { agent, csrfToken } = await makeAgent();

    const preview = await agent.get(`/api/auth/brand-invitations/${rawToken}`);
    expect(preview.status).toBe(200);
    expect(preview.body.invitation.companyName).toBe("Acme Co");

    const accept = await agent
      .post(`/api/auth/brand-invitations/${rawToken}/accept`)
      .set("X-CSRF-Token", csrfToken)
      .send({ password: "Sup3rSecret!1" });

    expect(accept.status).toBe(201);
    expect(accept.body.user.role).toBe("BRAND");

    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe("BRAND");
  });

  it("rejects an invalid/garbage token", async () => {
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post("/api/auth/brand-invitations/not-a-real-token/accept")
      .set("X-CSRF-Token", csrfToken)
      .send({ password: "Sup3rSecret!1" });
    expect(res.status).toBe(400);
  });

  it("rejects an expired invitation", async () => {
    const { rawToken } = await createInvitationAsAdmin({ email: "expired@example.com" });

    // Simulate time passing without needing a fake clock — same outcome
    // as the token genuinely expiring 7 days later.
    await prisma.brandInvitation.updateMany({
      where: { email: "expired@example.com" },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post(`/api/auth/brand-invitations/${rawToken}/accept`)
      .set("X-CSRF-Token", csrfToken)
      .send({ password: "Sup3rSecret!1" });

    expect(res.status).toBe(400);
  });

  it("cannot be reused after being accepted once", async () => {
    const { rawToken } = await createInvitationAsAdmin({ email: "onceonly@example.com" });

    const first = await makeAgent();
    const firstAccept = await first.agent
      .post(`/api/auth/brand-invitations/${rawToken}/accept`)
      .set("X-CSRF-Token", first.csrfToken)
      .send({ password: "Sup3rSecret!1" });
    expect(firstAccept.status).toBe(201);

    const second = await makeAgent();
    const secondAccept = await second.agent
      .post(`/api/auth/brand-invitations/${rawToken}/accept`)
      .set("X-CSRF-Token", second.csrfToken)
      .send({ password: "AnotherPass1" });

    expect(secondAccept.status).toBe(400);
  });
});

describe("brand invitations: referral attribution (Phase 4)", () => {
  it("lets an admin attribute a brand invitation to a referring creator, and it carries through to the accepted BrandProfile", async () => {
    const { email: creatorEmail } = await registerCreatorViaHttp();
    const referrerCreatorId = await getCreatorProfileId(creatorEmail);

    const { rawToken, response } = await createInvitationAsAdmin({
      email: "referred-brand@example.com",
      referredByCreatorId: referrerCreatorId,
    });
    expect(response.status).toBe(201);

    const { agent, csrfToken } = await makeAgent();
    const accept = await agent
      .post(`/api/auth/brand-invitations/${rawToken}/accept`)
      .set("X-CSRF-Token", csrfToken)
      .send({ password: "Sup3rSecret!1" });
    expect(accept.status).toBe(201);

    const brandProfile = await prisma.brandProfile.findUniqueOrThrow({ where: { userId: accept.body.user.id } });
    expect(brandProfile.referredByCreatorId).toBe(referrerCreatorId);
  });

  it("rejects a referral to a creator id that doesn't exist", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);

    const res = await agent
      .post("/api/admin/brand-invitations")
      .set("X-CSRF-Token", csrfToken)
      .send({
        email: "nope@example.com",
        companyName: "Acme",
        contactName: "A",
        referredByCreatorId: "00000000-0000-0000-0000-000000000000",
      });

    expect(res.status).toBe(400);
  });

  it("leaves referredByCreatorId null when no referrer was given", async () => {
    const { rawToken } = await createInvitationAsAdmin({ email: "unreferred@example.com" });
    const { agent, csrfToken } = await makeAgent();
    const accept = await agent
      .post(`/api/auth/brand-invitations/${rawToken}/accept`)
      .set("X-CSRF-Token", csrfToken)
      .send({ password: "Sup3rSecret!1" });

    const brandProfile = await prisma.brandProfile.findUniqueOrThrow({ where: { userId: accept.body.user.id } });
    expect(brandProfile.referredByCreatorId).toBeNull();
  });

  it("never lets a non-admin set referredByCreatorId (role-gated same as the rest of invitation creation)", async () => {
    const creator = await registerCreatorViaHttp();
    const res = await creator.agent
      .post("/api/admin/brand-invitations")
      .set("X-CSRF-Token", creator.csrfToken)
      .send({
        email: "x@example.com",
        companyName: "Acme",
        contactName: "A",
        referredByCreatorId: "irrelevant",
      });
    expect(res.status).toBe(403);
  });
});

describe("brand invitations: expired flag (Phase 6)", () => {
  it("reports a still-PENDING invitation whose expiresAt has passed as expired, without persisting InvitationStatus.EXPIRED", async () => {
    await createInvitationAsAdmin({ email: "computed-expired@example.com" });
    await prisma.brandInvitation.updateMany({
      where: { email: "computed-expired@example.com" },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);
    const res = await agent.get("/api/admin/brand-invitations");

    const found = res.body.invitations.find((i: { email: string }) => i.email === "computed-expired@example.com");
    expect(found.expired).toBe(true);
    // The raw DB status is untouched — still PENDING, not EXPIRED — since
    // this is computed on read, not written anywhere.
    expect(found.status).toBe("PENDING");

    const raw = await prisma.brandInvitation.findFirst({ where: { email: "computed-expired@example.com" } });
    expect(raw?.status).toBe("PENDING");
  });

  it("does not report a non-expired PENDING invitation as expired", async () => {
    await createInvitationAsAdmin({ email: "not-expired@example.com" });
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);
    const res = await agent.get("/api/admin/brand-invitations");

    const found = res.body.invitations.find((i: { email: string }) => i.email === "not-expired@example.com");
    expect(found.expired).toBe(false);
  });

  it("does not report an ACCEPTED invitation as expired even if its original deadline has passed", async () => {
    const { rawToken } = await createInvitationAsAdmin({ email: "accepted-late@example.com" });
    const { agent: brandAgent, csrfToken: brandCsrf } = await makeAgent();
    await brandAgent
      .post(`/api/auth/brand-invitations/${rawToken}/accept`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ password: "Sup3rSecret!1" });
    await prisma.brandInvitation.updateMany({
      where: { email: "accepted-late@example.com" },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);
    const res = await agent.get("/api/admin/brand-invitations");

    const found = res.body.invitations.find((i: { email: string }) => i.email === "accepted-late@example.com");
    expect(found.status).toBe("ACCEPTED");
    expect(found.expired).toBe(false);
  });
});

describe("brand invitations: revocation (Phase 6)", () => {
  it("lets an admin revoke a pending invitation", async () => {
    const { response } = await createInvitationAsAdmin({ email: "to-revoke@example.com" });
    const invitationId = response.body.invitation.id;

    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post(`/api/admin/brand-invitations/${invitationId}/revoke`)
      .set("X-CSRF-Token", csrfToken);

    expect(res.status).toBe(200);
    expect(res.body.invitation.status).toBe("REVOKED");
  });

  it("never returns the token hash in the revoke response either", async () => {
    const { response } = await createInvitationAsAdmin({ email: "revoke-no-hash@example.com" });
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post(`/api/admin/brand-invitations/${response.body.invitation.id}/revoke`)
      .set("X-CSRF-Token", csrfToken);

    expect(res.body.invitation.tokenHash).toBeUndefined();
  });

  it("a revoked invitation can no longer be accepted", async () => {
    const { rawToken, response } = await createInvitationAsAdmin({ email: "revoked-then-tried@example.com" });
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent.post(`/api/admin/brand-invitations/${response.body.invitation.id}/revoke`).set("X-CSRF-Token", csrfToken);

    const { agent: brandAgent, csrfToken: brandCsrf } = await makeAgent();
    const accept = await brandAgent
      .post(`/api/auth/brand-invitations/${rawToken}/accept`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ password: "Sup3rSecret!1" });

    expect(accept.status).toBe(400);
  });

  it("cannot revoke an already-accepted invitation", async () => {
    const { rawToken, response } = await createInvitationAsAdmin({ email: "accepted-cant-revoke@example.com" });
    const { agent: brandAgent, csrfToken: brandCsrf } = await makeAgent();
    await brandAgent
      .post(`/api/auth/brand-invitations/${rawToken}/accept`)
      .set("X-CSRF-Token", brandCsrf)
      .send({ password: "Sup3rSecret!1" });

    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post(`/api/admin/brand-invitations/${response.body.invitation.id}/revoke`)
      .set("X-CSRF-Token", csrfToken);

    expect(res.status).toBe(409);
  });

  it("cannot revoke an already-revoked invitation", async () => {
    const { response } = await createInvitationAsAdmin({ email: "double-revoke@example.com" });
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent.post(`/api/admin/brand-invitations/${response.body.invitation.id}/revoke`).set("X-CSRF-Token", csrfToken);

    const second = await agent
      .post(`/api/admin/brand-invitations/${response.body.invitation.id}/revoke`)
      .set("X-CSRF-Token", csrfToken);
    expect(second.status).toBe(409);
  });

  it("404s revoking a nonexistent invitation", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post("/api/admin/brand-invitations/00000000-0000-0000-0000-000000000000/revoke")
      .set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(404);
  });

  it("a creator cannot revoke an invitation", async () => {
    const { response } = await createInvitationAsAdmin({ email: "creator-cant-revoke@example.com" });
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post(`/api/admin/brand-invitations/${response.body.invitation.id}/revoke`)
      .set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(403);
  });

  it("an unauthenticated request cannot revoke an invitation", async () => {
    const { response } = await createInvitationAsAdmin({ email: "unauth-cant-revoke@example.com" });
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post(`/api/admin/brand-invitations/${response.body.invitation.id}/revoke`)
      .set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(401);
  });

  it("records BRAND_INVITATION_REVOKED in the audit log", async () => {
    const { response } = await createInvitationAsAdmin({ email: "audited-revoke@example.com" });
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent.post(`/api/admin/brand-invitations/${response.body.invitation.id}/revoke`).set("X-CSRF-Token", csrfToken);

    const entry = await prisma.auditLog.findFirst({
      where: { action: "BRAND_INVITATION_REVOKED", targetId: response.body.invitation.id },
    });
    expect(entry).not.toBeNull();
  });
});
