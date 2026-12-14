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

/**
 * Mocks google-auth-library's OAuth2Client entirely — no test here ever
 * makes a real network call to Google. `mockVerifyIdToken` is reassigned
 * per test (resolve with a fake payload, or reject to simulate an
 * invalid/expired/bad-audience token — google-auth-library's own
 * `verifyIdToken` throws for all three of those cases rather than
 * returning distinct error types, so this suite tests that "rejected
 * verification" is always treated as 401, without pretending to
 * distinguish causes the library itself doesn't expose).
 */
// `vi.mock` factories are hoisted above regular variable declarations, so
// the mock fn itself must be created via `vi.hoisted` to avoid a
// temporal-dead-zone error when the factory runs.
const mockVerifyIdToken = vi.hoisted(() => vi.fn());

vi.mock("google-auth-library", () => ({
  // A plain `function`, not an arrow function — arrow functions can't be
  // used with `new`, and google.service.ts constructs this with `new
  // OAuth2Client(...)`.
  OAuth2Client: vi.fn().mockImplementation(function MockOAuth2Client() {
    return { verifyIdToken: mockVerifyIdToken };
  }),
}));

interface FakePayload {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
}

function queueGooglePayload(overrides: Partial<FakePayload> = {}): FakePayload {
  const payload: FakePayload = {
    sub: overrides.sub ?? `google-sub-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    email: overrides.email ?? `google-user-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
    email_verified: overrides.email_verified ?? true,
    name: overrides.name ?? "Google User",
  };
  mockVerifyIdToken.mockResolvedValueOnce({ getPayload: () => payload });
  return payload;
}

async function signInWithGoogle(idToken = "fake-id-token") {
  const { agent, csrfToken } = await makeAgent();
  const res = await agent.post("/api/auth/google").set("X-CSRF-Token", csrfToken).send({ idToken });
  return { agent, csrfToken, response: res };
}

describe("GET /api/auth/providers", () => {
  it("reports google enabled (test env has GOOGLE_CLIENT_ID set) and x permanently disabled with a cost reason", async () => {
    const { agent } = await makeAgent();
    const res = await agent.get("/api/auth/providers");
    expect(res.status).toBe(200);
    expect(res.body.google.enabled).toBe(true);
    expect(res.body.x.enabled).toBe(false);
    expect(res.body.x.reason).toMatch(/billable|pay-per-use|users\/me/i);
  });
});

describe("Google sign-in: first-time registration", () => {
  it("creates a new Creator account with no password", async () => {
    const payload = queueGooglePayload();
    const { response } = await signInWithGoogle();

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe("CREATOR");
    expect(response.body.user.email).toBe(payload.email);

    const user = await prisma.user.findUniqueOrThrow({ where: { email: payload.email } });
    expect(user.passwordHash).toBeNull();
    expect(user.role).toBe("CREATOR");

    const link = await prisma.externalAuthAccount.findUnique({
      where: { provider_providerUserId: { provider: "GOOGLE", providerUserId: payload.sub } },
    });
    expect(link?.userId).toBe(user.id);

    const profile = await prisma.creatorProfile.findUnique({ where: { userId: user.id } });
    expect(profile?.displayName).toBe(payload.name);
    expect(profile?.countryRegion).toBeNull();
  });

  it("rejects an unverified email before creating anything", async () => {
    const payload = queueGooglePayload({ email_verified: false });
    const { response } = await signInWithGoogle();

    expect(response.status).toBe(401);
    const user = await prisma.user.findUnique({ where: { email: payload.email } });
    expect(user).toBeNull();
  });

  it("rejects an invalid or expired token (verifyIdToken throws)", async () => {
    mockVerifyIdToken.mockRejectedValueOnce(new Error("Token used too late"));
    const { response } = await signInWithGoogle();
    expect(response.status).toBe(401);
  });

  it("rejects a token with the wrong audience (verifyIdToken throws)", async () => {
    mockVerifyIdToken.mockRejectedValueOnce(new Error("Wrong recipient, payload audience != requiredAudience"));
    const { response } = await signInWithGoogle();
    expect(response.status).toBe(401);
  });
});

describe("Google sign-in: returning login", () => {
  it("signs into the same account on a second sign-in with the same Google subject, without duplicating anything", async () => {
    const payload = queueGooglePayload();
    const first = await signInWithGoogle();
    expect(first.response.status).toBe(201);
    const userId = first.response.body.user.id;

    queueGooglePayload({ sub: payload.sub, email: payload.email });
    const second = await signInWithGoogle();
    expect(second.response.status).toBe(200);
    expect(second.response.body.user.id).toBe(userId);

    const users = await prisma.user.findMany({ where: { email: payload.email } });
    expect(users).toHaveLength(1);
    const links = await prisma.externalAuthAccount.findMany({ where: { providerUserId: payload.sub } });
    expect(links).toHaveLength(1);
  });

  it("rejects sign-in for a deactivated account", async () => {
    const payload = queueGooglePayload();
    const first = await signInWithGoogle();
    expect(first.response.status).toBe(201);

    await prisma.user.update({ where: { id: first.response.body.user.id }, data: { isActive: false } });

    queueGooglePayload({ sub: payload.sub, email: payload.email });
    const second = await signInWithGoogle();
    expect(second.response.status).toBe(403);
  });
});

describe("Google sign-in: secure account linking", () => {
  it("links to an existing Creator account with the same Google-verified email, rather than creating a duplicate", async () => {
    const { email } = await registerCreatorViaHttp();
    const existingUser = await prisma.user.findUniqueOrThrow({ where: { email } });

    const payload = queueGooglePayload({ email });
    const { response } = await signInWithGoogle();

    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe(existingUser.id);

    const users = await prisma.user.findMany({ where: { email } });
    expect(users).toHaveLength(1);

    const link = await prisma.externalAuthAccount.findUnique({
      where: { provider_providerUserId: { provider: "GOOGLE", providerUserId: payload.sub } },
    });
    expect(link?.userId).toBe(existingUser.id);

    const auditEntry = await prisma.auditLog.findFirst({
      where: { action: "EXTERNAL_ACCOUNT_LINKED", actorUserId: existingUser.id },
    });
    expect(auditEntry).not.toBeNull();
  });

  it("never links to, signs into, or duplicates an existing Admin account for a matching email", async () => {
    const admin = await createAdminDirectly();
    queueGooglePayload({ email: admin.email });
    const { response } = await signInWithGoogle();

    expect(response.status).toBe(409);

    const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: admin.email } });
    expect(adminUser.role).toBe("ADMIN");
    const link = await prisma.externalAuthAccount.findFirst({ where: { userId: adminUser.id } });
    expect(link).toBeNull();

    // The admin's own password login still works, completely unaffected.
    const adminLogin = await loginViaHttp(admin.email, DEFAULT_PASSWORD);
    expect(adminLogin.response.status).toBe(200);
    expect(adminLogin.response.body.user.role).toBe("ADMIN");
  });

  it("never links to, signs into, or duplicates an existing Brand account for a matching email", async () => {
    const brand = await createBrandDirectly();
    queueGooglePayload({ email: brand.email });
    const { response } = await signInWithGoogle();

    expect(response.status).toBe(409);

    const brandUser = await prisma.user.findUniqueOrThrow({ where: { email: brand.email } });
    expect(brandUser.role).toBe("BRAND");
    const link = await prisma.externalAuthAccount.findFirst({ where: { userId: brandUser.id } });
    expect(link).toBeNull();
  });
});

describe("Regression: existing password authentication", () => {
  it("still works for an ordinary email/password Creator after passwordHash became nullable", async () => {
    const { email } = await registerCreatorViaHttp();
    const { response } = await loginViaHttp(email, DEFAULT_PASSWORD);
    expect(response.status).toBe(200);
  });

  it("rejects a password login attempt for a Google-only account (no password set)", async () => {
    const payload = queueGooglePayload();
    const created = await signInWithGoogle();
    expect(created.response.status).toBe(201);

    const { response } = await loginViaHttp(payload.email, "SomeGuessedPassword1");
    expect(response.status).toBe(401);
  });
});
