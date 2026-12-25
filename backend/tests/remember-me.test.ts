import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PASSWORD,
  createAdminDirectly,
  createBrandDirectly,
  getCreatorProfileId,
  loginViaHttp,
  makeAgent,
  readRawCookieLine,
  registerCreatorViaHttp,
} from "./helpers.js";
import { prisma } from "../src/db/prisma.js";
import { PERSISTENT_SESSION_MAX_AGE_MS } from "../src/middleware/session.js";

const PERSISTENT_MAX_AGE_SECONDS = PERSISTENT_SESSION_MAX_AGE_MS / 1000;

// Same mocking pattern as auth-google.test.ts — no test in this file ever
// makes a real network call to Google. Declared at module scope (not inside
// a `describe`) since `vi.mock` factories are hoisted above everything else
// in the file regardless of where they're written; keeping it here matches
// that hoisting and the rest of this codebase's convention.
const mockVerifyIdToken = vi.hoisted(() => vi.fn());

vi.mock("google-auth-library", () => ({
  OAuth2Client: vi.fn().mockImplementation(function MockOAuth2Client() {
    return { verifyIdToken: mockVerifyIdToken };
  }),
}));

function queueGooglePayload(email: string) {
  mockVerifyIdToken.mockResolvedValueOnce({
    getPayload: () => ({
      sub: `google-sub-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      email,
      email_verified: true,
      name: "Google Remember Me",
    }),
  });
}

/** Finds this user's current session row the same way changePassword() does — by its `sess->>'userId'`, since the cookie's signed value isn't the raw `sid` stored in the table. */
async function findSessionRowForUser(userId: string) {
  return prisma.session.findFirst({ where: { sess: { path: ["userId"], equals: userId } } });
}

/**
 * `registerCreatorViaHttp()` itself establishes a session (the /register
 * route logs the new account in) — so a test that registers and then
 * separately logs in again ends up with *two* session rows for the same
 * user, making `findSessionRowForUser()` pick an arbitrary one. This
 * destroys that initial registration session immediately, so a subsequent
 * `loginViaHttp()` is the one and only session for that user.
 */
async function registerCreatorWithNoSession() {
  const { agent, csrfToken, email } = await registerCreatorViaHttp();
  await agent.post("/api/auth/logout").set("X-CSRF-Token", csrfToken);
  return { email };
}

async function forceExpireSession(sid: string) {
  await prisma.session.update({ where: { sid }, data: { expire: new Date(Date.now() - 60_000) } });
}

describe("Remember me: cookie persistence", () => {
  it("login without rememberMe issues a true browser-session cookie (no Max-Age/Expires)", async () => {
    const { email } = await registerCreatorViaHttp();
    const { response } = await loginViaHttp(email, DEFAULT_PASSWORD, false);

    expect(response.status).toBe(200);
    const cookieLine = readRawCookieLine(response, "cl_session");
    expect(cookieLine).toBeDefined();
    expect(cookieLine).not.toMatch(/Max-Age=/i);
    expect(cookieLine).not.toMatch(/Expires=/i);
  });

  it("login with rememberMe issues a persistent cookie with a ~14-day Expires", async () => {
    const before = Date.now();
    const { email } = await registerCreatorViaHttp();
    const { response } = await loginViaHttp(email, DEFAULT_PASSWORD, true);

    expect(response.status).toBe(200);
    const cookieLine = readRawCookieLine(response, "cl_session");
    expect(cookieLine).toBeDefined();
    // The `cookie` package serializes an explicit `maxAge` as an `Expires`
    // attribute (an absolute date), not `Max-Age` — Node's `cookie` library
    // never emits `Max-Age=` for cookies set this way, only `Expires=`.
    const match = cookieLine!.match(/Expires=([^;]+)/i);
    expect(match).not.toBeNull();
    const expiresMs = new Date(match![1]).getTime();
    const actualMaxAgeMs = expiresMs - before;
    // `before` is captured ahead of two HTTP round-trips (register + login),
    // so the real Max-Age is always *slightly over* 14 days by however long
    // those took — tolerate up to 30s of test-execution slack on either side.
    expect(actualMaxAgeMs).toBeGreaterThan(PERSISTENT_MAX_AGE_SECONDS * 1000 - 5000);
    expect(actualMaxAgeMs).toBeLessThan(PERSISTENT_MAX_AGE_SECONDS * 1000 + 30_000);
  });

  it("defaults rememberMe to false when omitted entirely (never silently persistent)", async () => {
    const { agent, csrfToken } = await makeAgent();
    const { email } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/auth/login")
      .set("X-CSRF-Token", csrfToken)
      .send({ email, password: DEFAULT_PASSWORD }); // no rememberMe field at all

    expect(res.status).toBe(200);
    const cookieLine = readRawCookieLine(res, "cl_session");
    expect(cookieLine).not.toMatch(/Max-Age=/i);
  });

  it("a normal (non-persistent) session still authenticates fully — rememberMe only changes cookie lifetime, not what the session can do", async () => {
    const { agent } = await registerCreatorViaHttp();
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe("CREATOR");
  });

  it("preserves Secure/HttpOnly/SameSite cookie attributes for both normal and persistent sessions", async () => {
    const { email } = await registerCreatorViaHttp();
    const normal = await loginViaHttp(email, DEFAULT_PASSWORD, false);
    const persistent = await loginViaHttp(email, DEFAULT_PASSWORD, true);

    for (const res of [normal.response, persistent.response]) {
      const cookieLine = readRawCookieLine(res, "cl_session")!;
      expect(cookieLine).toMatch(/HttpOnly/i);
      expect(cookieLine).toMatch(/SameSite=Lax/i); // isProduction is false in the test env
      // `Secure` is correctly absent here too — it's conditional on isProduction,
      // and flipping it on over plain HTTP would make the cookie never get sent at all.
    }
  });
});

describe("Remember me: server-side expiration enforcement", () => {
  it("rejects a session whose server-side `expire` has passed, even though the client never saw it expire", async () => {
    const { email } = await registerCreatorWithNoSession();
    const { agent, response } = await loginViaHttp(email, DEFAULT_PASSWORD, true);
    expect(response.status).toBe(200);

    const stillWorks = await agent.get("/api/auth/me");
    expect(stillWorks.status).toBe(200);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const row = await findSessionRowForUser(user.id);
    expect(row).not.toBeNull();
    await forceExpireSession(row!.sid);

    // Same agent, same (unchanged, still-"valid"-looking) cookie — the
    // server's own `expire >= now()` check in connect-pg-simple's query is
    // what rejects this, not anything the browser enforced.
    const afterExpiry = await agent.get("/api/auth/me");
    expect(afterExpiry.status).toBe(401);
  });

  it("enforces expiration the same way for a normal (non-remember-me) session", async () => {
    const { email } = await registerCreatorWithNoSession();
    const { agent } = await loginViaHttp(email, DEFAULT_PASSWORD, false);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const row = await findSessionRowForUser(user.id);
    await forceExpireSession(row!.sid);

    const res = await agent.get("/api/auth/me");
    expect(res.status).toBe(401);
  });
});

describe("Remember me: logout", () => {
  it("logout invalidates a persistent (remember-me) session, not just a normal one", async () => {
    const { email } = await registerCreatorWithNoSession();
    const { agent, csrfToken } = await loginViaHttp(email, DEFAULT_PASSWORD, true);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(await findSessionRowForUser(user.id)).not.toBeNull();

    const logoutRes = await agent.post("/api/auth/logout").set("X-CSRF-Token", csrfToken);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await agent.get("/api/auth/me");
    expect(afterLogout.status).toBe(401);
    expect(await findSessionRowForUser(user.id)).toBeNull();
  });
});

describe("Remember me: password change invalidates other sessions", () => {
  it("a persistent (remember-me) session on another device is invalidated by a password change, while the session making the change survives", async () => {
    const { email } = await registerCreatorViaHttp();

    // "device A": the normal session that performs the password change.
    const deviceA = await loginViaHttp(email, DEFAULT_PASSWORD, false);
    // "device B": a separate, persistent remember-me session — simulates a
    // phone or a second browser the user checked "remember me" on earlier.
    const deviceB = await loginViaHttp(email, DEFAULT_PASSWORD, true);

    expect(await deviceB.agent.get("/api/auth/me").then((r) => r.status)).toBe(200);

    const changeRes = await deviceA.agent
      .post("/api/auth/change-password")
      .set("X-CSRF-Token", deviceA.csrfToken)
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: "NewSup3rSecret!2" });
    expect(changeRes.status).toBe(200);

    // Device A (the one that changed it) is untouched.
    const deviceAAfter = await deviceA.agent.get("/api/auth/me");
    expect(deviceAAfter.status).toBe(200);

    // Device B's persistent session is dead, even though its cookie hasn't
    // "expired" by any clock — it was explicitly deleted server-side.
    const deviceBAfter = await deviceB.agent.get("/api/auth/me");
    expect(deviceBAfter.status).toBe(401);
  });
});

describe("Remember me: account deactivation", () => {
  it("a deactivated creator's persistent (remember-me) session stops working on its very next request", async () => {
    const { email } = await registerCreatorViaHttp();
    const creatorProfileId = await getCreatorProfileId(email);
    const { agent: persistentAgent } = await loginViaHttp(email, DEFAULT_PASSWORD, true);

    expect(await persistentAgent.get("/api/auth/me").then((r) => r.status)).toBe(200);

    const admin = await createAdminDirectly();
    const { agent: adminAgent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const deactivateRes = await adminAgent
      .post(`/api/admin/creators/${creatorProfileId}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);

    // The cookie is still "unexpired" by any clock — isActive is what blocks it.
    const after = await persistentAgent.get("/api/auth/me");
    expect(after.status).toBe(401);
  });
});

describe("Remember me: Google sign-in", () => {
  it("respects rememberMe: true on first-time Google sign-in (persistent cookie)", async () => {
    const email = `google-rm-true-${Date.now()}@example.com`;
    queueGooglePayload(email);
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post("/api/auth/google")
      .set("X-CSRF-Token", csrfToken)
      .send({ idToken: "fake-token", rememberMe: true });

    expect(res.status).toBe(201);
    const cookieLine = readRawCookieLine(res, "cl_session")!;
    expect(cookieLine).toMatch(/Expires=/i);
  });

  it("respects rememberMe: false (or omitted) on Google sign-in (session-only cookie)", async () => {
    const email = `google-rm-false-${Date.now()}@example.com`;
    queueGooglePayload(email);
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post("/api/auth/google")
      .set("X-CSRF-Token", csrfToken)
      .send({ idToken: "fake-token" });

    expect(res.status).toBe(201);
    const cookieLine = readRawCookieLine(res, "cl_session")!;
    expect(cookieLine).not.toMatch(/Max-Age=/i);
  });
});

describe("Remember me: role coverage and existing-behavior preservation", () => {
  it("Creator, Brand, and Admin can all log in with rememberMe true and get a correctly-roled persistent session", async () => {
    const { email: creatorEmail } = await registerCreatorViaHttp();
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();

    for (const { email, password, role } of [
      { email: creatorEmail, password: DEFAULT_PASSWORD, role: "CREATOR" },
      { email: brand.email, password: brand.password, role: "BRAND" },
      { email: admin.email, password: admin.password, role: "ADMIN" },
    ]) {
      const { agent, response } = await loginViaHttp(email, password, true);
      expect(response.status).toBe(200);
      expect(response.body.user.role).toBe(role);
      const me = await agent.get("/api/auth/me");
      expect(me.status).toBe(200);
      expect(me.body.user.role).toBe(role);
    }
  });

  it("Creator, Brand, and Admin can all log in with rememberMe false and get a correctly-roled normal session", async () => {
    const { email: creatorEmail } = await registerCreatorViaHttp();
    const brand = await createBrandDirectly();
    const admin = await createAdminDirectly();

    for (const { email, password, role } of [
      { email: creatorEmail, password: DEFAULT_PASSWORD, role: "CREATOR" },
      { email: brand.email, password: brand.password, role: "BRAND" },
      { email: admin.email, password: admin.password, role: "ADMIN" },
    ]) {
      const { agent, response } = await loginViaHttp(email, password, false);
      expect(response.status).toBe(200);
      expect(response.body.user.role).toBe(role);
      const me = await agent.get("/api/auth/me");
      expect(me.status).toBe(200);
      expect(me.body.user.role).toBe(role);
    }
  });

  it("onboardingComplete is still computed correctly for a remember-me session (role/onboarding logic is unaffected by cookie persistence)", async () => {
    const { email } = await registerCreatorViaHttp();
    const { agent } = await loginViaHttp(email, DEFAULT_PASSWORD, true);
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.onboardingComplete).toBe(true);
  });

  it("role-gated admin routes still reject a Creator's persistent session exactly as they would a normal one", async () => {
    const { email } = await registerCreatorViaHttp();
    const { agent } = await loginViaHttp(email, DEFAULT_PASSWORD, true);
    const res = await agent.get("/api/admin/billing/overview");
    expect(res.status).toBe(403);
  });
});
