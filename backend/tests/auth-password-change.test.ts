import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PASSWORD,
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";
import { prisma } from "../src/db/prisma.js";

// Same mocking approach as auth-google.test.ts, duplicated here (not
// shared) since `vi.mock` is file-scoped and hoisted — no real network
// call to Google is ever made by this file either.
const mockVerifyIdToken = vi.hoisted(() => vi.fn());
vi.mock("google-auth-library", () => ({
  OAuth2Client: vi.fn().mockImplementation(function MockOAuth2Client() {
    return { verifyIdToken: mockVerifyIdToken };
  }),
}));

async function signUpViaGoogle() {
  const sub = `pw-change-google-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const email = `${sub}@example.com`;
  mockVerifyIdToken.mockResolvedValueOnce({
    getPayload: () => ({ sub, email, email_verified: true, name: "Google Creator" }),
  });
  const { agent, csrfToken } = await makeAgent();
  const res = await agent.post("/api/auth/google").set("X-CSRF-Token", csrfToken).send({ idToken: "fake-id-token-1234567890" });
  return { agent, csrfToken, email, response: res };
}

describe("GET /api/auth/me: hasPassword", () => {
  it("is true for a password-registered creator", async () => {
    const { agent } = await registerCreatorViaHttp();
    const me = await agent.get("/api/auth/me");
    expect(me.body.hasPassword).toBe(true);
  });

  it("is false for a Google-only creator who has never set one", async () => {
    const { agent } = await signUpViaGoogle();
    const me = await agent.get("/api/auth/me");
    expect(me.body.hasPassword).toBe(false);
  });

  it("is true for a brand and an admin", async () => {
    const brand = await createBrandDirectly();
    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    expect((await brandAgent.get("/api/auth/me")).body.hasPassword).toBe(true);

    const admin = await createAdminDirectly();
    const { agent: adminAgent } = await loginViaHttp(admin.email, admin.password);
    expect((await adminAgent.get("/api/auth/me")).body.hasPassword).toBe(true);
  });
});

describe("POST /api/auth/change-password", () => {
  it("rejects an unauthenticated request", async () => {
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: "x", newPassword: "NewPassw0rd1" });
    expect(res.status).toBe(401);
  });

  it("rejects the wrong current password", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: "TotallyWrongPassword1", newPassword: "NewPassw0rd1" });
    expect(res.status).toBe(401);
  });

  it("rejects a missing current password when one is required", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ newPassword: "NewPassw0rd1" });
    expect(res.status).toBe(400);
  });

  it("rejects a new password that doesn't meet the existing password policy", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: "short" });
    expect(res.status).toBe(400);
  });

  it("changes the password for a creator and the new password works on next login", async () => {
    const { agent, csrfToken, email } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: "BrandNewPassw0rd1" });
    expect(res.status).toBe(200);

    const oldLogin = await loginViaHttp(email, DEFAULT_PASSWORD);
    expect(oldLogin.response.status).toBe(401);

    const newLogin = await loginViaHttp(email, "BrandNewPassw0rd1");
    expect(newLogin.response.status).toBe(200);
  });

  it("changes the password for a brand", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const res = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: brand.password, newPassword: "BrandNewPassw0rd1" });
    expect(res.status).toBe(200);

    const newLogin = await loginViaHttp(brand.email, "BrandNewPassw0rd1");
    expect(newLogin.response.status).toBe(200);
  });

  it("changes the password for an admin", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: admin.password, newPassword: "BrandNewPassw0rd1" });
    expect(res.status).toBe(200);

    const newLogin = await loginViaHttp(admin.email, "BrandNewPassw0rd1");
    expect(newLogin.response.status).toBe(200);
  });

  it("lets a Google-only account set a password for the first time, without a current password", async () => {
    const { agent, csrfToken, email } = await signUpViaGoogle();

    const withoutCurrent = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ newPassword: "FirstPassw0rd1" });
    expect(withoutCurrent.status).toBe(200);

    const passwordLogin = await loginViaHttp(email, "FirstPassw0rd1");
    expect(passwordLogin.response.status).toBe(200);
  });

  it("ignores a current password sent for a Google-only account with none set (no verification possible, none needed)", async () => {
    const { agent, csrfToken, email } = await signUpViaGoogle();
    const res = await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: "WhateverIrrelevant1", newPassword: "FirstPassw0rd1" });
    expect(res.status).toBe(200);

    const passwordLogin = await loginViaHttp(email, "FirstPassw0rd1");
    expect(passwordLogin.response.status).toBe(200);
  });

  it("invalidates every other session for the same user, but keeps the current one logged in", async () => {
    const { email } = await registerCreatorViaHttp();

    // A second, independent session for the same account (e.g. another
    // device/browser) — logging in doesn't invalidate a prior session in
    // this app, so both are simultaneously valid before the password change.
    const { agent: deviceA, csrfToken: csrfA } = await loginViaHttp(email, DEFAULT_PASSWORD);
    const { agent: deviceB } = await loginViaHttp(email, DEFAULT_PASSWORD);

    expect((await deviceA.get("/api/auth/me")).status).toBe(200);
    expect((await deviceB.get("/api/auth/me")).status).toBe(200);

    const change = await deviceA
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfA)
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: "BrandNewPassw0rd1" });
    expect(change.status).toBe(200);

    // The device that made the change stays logged in...
    expect((await deviceA.get("/api/auth/me")).status).toBe(200);
    // ...but the other device's session is gone.
    expect((await deviceB.get("/api/auth/me")).status).toBe(401);
  });

  it("records PASSWORD_CHANGED in the audit log", async () => {
    const { agent, csrfToken, email } = await registerCreatorViaHttp();
    await agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: "BrandNewPassw0rd1" });

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const entry = await prisma.auditLog.findFirst({ where: { action: "PASSWORD_CHANGED", actorUserId: user.id } });
    expect(entry).not.toBeNull();
  });
});
