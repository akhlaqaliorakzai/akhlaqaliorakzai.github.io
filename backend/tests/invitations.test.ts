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
