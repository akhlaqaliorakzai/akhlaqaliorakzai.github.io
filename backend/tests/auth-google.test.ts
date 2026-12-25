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
import { findOrCreateOrLinkGoogleUser } from "../src/modules/auth/google.service.js";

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

  it("reports onboardingComplete: false immediately after a first-time Google signup (no country/region or X profile yet)", async () => {
    queueGooglePayload();
    const { agent, csrfToken } = await signInWithGoogle();
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.onboardingComplete).toBe(false);

    // Confirms this isn't just a one-off read: filling in the two missing
    // pieces (the same way the Creator Profile page does it) flips it to
    // true, proving the flag is actually derived from real data, not
    // frozen at account-creation time.
    await agent
      .patch("/api/creators/me")
      .set("X-CSRF-Token", csrfToken)
      .send({ countryRegion: "Canada" });
    await agent
      .put("/api/creators/me/social-accounts/X")
      .set("X-CSRF-Token", csrfToken)
      .send({ profileUrl: "https://x.com/googlecreator" });

    const meAfter = await agent.get("/api/auth/me");
    expect(meAfter.body.onboardingComplete).toBe(true);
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

describe("Google-registered creator's null countryRegion in admin-facing responses", () => {
  // Backing data for the type fix in src/services/admin-directory.service.ts
  // (AdminCreatorListItem.countryRegion) and src/types/campaign-management.ts
  // (CampaignApplication/CampaignParticipant.creatorProfile.countryRegion) —
  // both were typed as `string` even though a Google-registered creator can
  // genuinely have `null` here. The API itself always returned the real
  // value correctly; this just confirms that real value is actually `null`
  // (not omitted, not the literal string "null") so the now-corrected
  // frontend types describe real API behavior.
  it("GET /api/admin/creators reports null, not a missing field or the string \"null\"", async () => {
    const payload = queueGooglePayload();
    const created = await signInWithGoogle();
    expect(created.response.status).toBe(201);

    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);
    const list = await adminLogin.agent.get("/api/admin/creators");

    expect(list.status).toBe(200);
    const entry = list.body.creators.find((c: { user: { email: string } }) => c.user.email === payload.email);
    expect(entry).toBeDefined();
    expect("countryRegion" in entry).toBe(true);
    expect(entry.countryRegion).toBeNull();
  });
});

describe("Google sign-in: concurrency / race conditions", () => {
  // These call `findOrCreateOrLinkGoogleUser` directly rather than over
  // HTTP, bypassing `verifyGoogleIdToken` (irrelevant to this race — it
  // operates purely on an already-verified identity) and the mocked
  // OAuth2Client. Both invocations start executing before either awaits a
  // DB round trip, so they genuinely race against Postgres's real unique
  // constraints — not a simulated/fake race.

  it("resolves a concurrent race for a brand-new Google identity without creating a duplicate user", async () => {
    const identity = {
      sub: `race-new-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      email: `race-new-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
      name: "Race New",
    };

    const [resultA, resultB] = await Promise.all([
      findOrCreateOrLinkGoogleUser(identity),
      findOrCreateOrLinkGoogleUser(identity),
    ]);

    expect(resultA.user.id).toBe(resultB.user.id);
    // Exactly one side of the race actually inserted the row; the other
    // resolved it gracefully rather than throwing.
    expect([resultA.created, resultB.created].filter(Boolean)).toHaveLength(1);

    const users = await prisma.user.findMany({ where: { email: identity.email } });
    expect(users).toHaveLength(1);
    expect(users[0].role).toBe("CREATOR");

    const links = await prisma.externalAuthAccount.findMany({ where: { providerUserId: identity.sub } });
    expect(links).toHaveLength(1);
  });

  it("resolves a concurrent race when linking Google to the same existing Creator account", async () => {
    const { email } = await registerCreatorViaHttp();
    const existingUser = await prisma.user.findUniqueOrThrow({ where: { email } });
    const identity = { sub: `race-link-${Date.now()}-${Math.random().toString(36).slice(2)}`, email, name: "Race Link" };

    const [resultA, resultB] = await Promise.all([
      findOrCreateOrLinkGoogleUser(identity),
      findOrCreateOrLinkGoogleUser(identity),
    ]);

    expect(resultA.user.id).toBe(existingUser.id);
    expect(resultB.user.id).toBe(existingUser.id);
    expect(resultA.created).toBe(false);
    expect(resultB.created).toBe(false);

    const links = await prisma.externalAuthAccount.findMany({ where: { providerUserId: identity.sub } });
    expect(links).toHaveLength(1);

    // Only the winner of the race actually wrote the audit entry — the
    // loser's recovery path doesn't re-log a linking event that didn't
    // happen on its side.
    const auditEntries = await prisma.auditLog.findMany({
      where: { action: "EXTERNAL_ACCOUNT_LINKED", targetId: existingUser.id },
    });
    expect(auditEntries).toHaveLength(1);
  });

  it("resolves cleanly when a second request arrives after the first has already fully committed", async () => {
    const identity = {
      sub: `sequential-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      email: `sequential-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
      name: "Sequential",
    };

    const first = await findOrCreateOrLinkGoogleUser(identity);
    expect(first.created).toBe(true);

    const second = await findOrCreateOrLinkGoogleUser(identity);
    expect(second.created).toBe(false);
    expect(second.user.id).toBe(first.user.id);

    const users = await prisma.user.findMany({ where: { email: identity.email } });
    expect(users).toHaveLength(1);
  });

  it("does not treat an unrelated database error as a successful authentication", async () => {
    const identity = {
      sub: `unrelated-error-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      email: `unrelated-error-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
      name: "Unrelated Error",
    };

    const spy = vi.spyOn(prisma.user, "create").mockRejectedValueOnce(new Error("connection reset"));
    try {
      await expect(findOrCreateOrLinkGoogleUser(identity)).rejects.toThrow("connection reset");
    } finally {
      spy.mockRestore();
    }

    const users = await prisma.user.findMany({ where: { email: identity.email } });
    expect(users).toHaveLength(0);
  });

  it("still rejects linking to an existing Admin/Brand account when the race-recovery path is reachable", async () => {
    // Confirms the P2002-recovery code added for this fix never becomes a
    // second way to reach an Admin/Brand account: a race can only ever be
    // "the same Creator-bound identity twice," never a path around the
    // role check, because the role check runs and throws *before* any
    // create is attempted.
    const admin = await createAdminDirectly();
    const identity = { sub: `race-admin-${Date.now()}`, email: admin.email, name: "Race Admin" };

    const results = await Promise.allSettled([
      findOrCreateOrLinkGoogleUser(identity),
      findOrCreateOrLinkGoogleUser(identity),
    ]);

    for (const result of results) {
      expect(result.status).toBe("rejected");
    }

    const link = await prisma.externalAuthAccount.findFirst({ where: { providerUserId: identity.sub } });
    expect(link).toBeNull();
  });
});
