import { OAuth2Client } from "google-auth-library";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { env } from "../../config/env.js";
import { writeAuditLog } from "../../utils/audit.js";
import { toSafeUser, type SafeUser } from "./auth.service.js";

export interface GoogleIdentity {
  sub: string;
  email: string;
  name?: string;
}

// Constructed once at module load, only if GOOGLE_CLIENT_ID is actually
// configured (see config/env.ts — this is an optional env var, unlike
// SESSION_SECRET/CSRF_SECRET). `null` here is the signal every function
// below uses to mean "Google sign-in isn't set up on this server," not a
// crash.
const client = env.GOOGLE_CLIENT_ID ? new OAuth2Client(env.GOOGLE_CLIENT_ID) : null;

export function isGoogleSignInConfigured(): boolean {
  return client !== null;
}

/**
 * Verifies the ID token's signature, audience (`aud` — must match our own
 * client id), issuer (`iss` — must be Google), and expiration (`exp`) via
 * google-auth-library's `verifyIdToken`, exactly as Google's own
 * documentation specifies (see docs/SOCIAL_AUTH_AND_ANALYTICS.md). Never
 * trusts any identity claim the *frontend* sends directly — only what
 * Google's signed token says. Also rejects an unverified email outright:
 * an unverified email is not proof the user controls that address, and
 * account-linking below depends on that proof.
 */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity> {
  if (!client) {
    throw new HttpError(503, "Google sign-in is not configured on this server.");
  }

  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_ID! });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, "Invalid or expired Google sign-in token.");
  }

  if (!payload?.sub || !payload.email) {
    throw new HttpError(401, "Invalid Google sign-in token.");
  }
  if (!payload.email_verified) {
    throw new HttpError(401, "Your Google account's email address is not verified.");
  }

  return { sub: payload.sub, email: payload.email.toLowerCase(), name: payload.name };
}

/**
 * Find-or-create-or-link logic. Structurally can only ever authenticate
 * into or create a role=CREATOR account:
 *   - A known Google subject -> sign into the linked user (whatever its
 *     role happens to be, but that's only ever CREATOR, because the other
 *     two branches never create an ExternalAuthAccount for anything else).
 *   - An unknown Google subject, but an existing Brand/Admin user with the
 *     same email -> rejected outright, not silently signed in or
 *     duplicated. Admin/Brand accounts are never reachable via Google.
 *   - An unknown Google subject, existing Creator with the same email ->
 *     linked. Safe specifically because `verifyGoogleIdToken` already
 *     proved this caller controls that email (Google's own
 *     `email_verified` claim) — this is deliberately stronger than "the
 *     strings happen to match."
 *   - Unknown everywhere -> a brand new Creator account + profile.
 */
export async function findOrCreateOrLinkGoogleUser(
  identity: GoogleIdentity,
): Promise<{ user: SafeUser; created: boolean }> {
  const existingLink = await prisma.externalAuthAccount.findUnique({
    where: { provider_providerUserId: { provider: "GOOGLE", providerUserId: identity.sub } },
    include: { user: true },
  });

  if (existingLink) {
    if (!existingLink.user.isActive) {
      throw new HttpError(403, "This account has been deactivated.");
    }
    return { user: toSafeUser(existingLink.user), created: false };
  }

  const existingUserByEmail = await prisma.user.findUnique({ where: { email: identity.email } });

  if (existingUserByEmail) {
    if (existingUserByEmail.role !== "CREATOR") {
      throw new HttpError(
        409,
        "An account with this email already exists and cannot be accessed through Google sign-in.",
      );
    }
    if (!existingUserByEmail.isActive) {
      throw new HttpError(403, "This account has been deactivated.");
    }

    await prisma.externalAuthAccount.create({
      data: {
        userId: existingUserByEmail.id,
        provider: "GOOGLE",
        providerUserId: identity.sub,
        email: identity.email,
      },
    });

    await writeAuditLog({
      actorUserId: existingUserByEmail.id,
      action: "EXTERNAL_ACCOUNT_LINKED",
      targetType: "User",
      targetId: existingUserByEmail.id,
      metadata: { provider: "GOOGLE" },
    });

    return { user: toSafeUser(existingUserByEmail), created: false };
  }

  const displayName = identity.name?.trim() || identity.email.split("@")[0];

  const user = await prisma.user.create({
    data: {
      email: identity.email,
      passwordHash: null,
      role: "CREATOR",
      creatorProfile: {
        // countryRegion intentionally omitted (stays null) — Google
        // doesn't provide it, and onboarding is never silently treated as
        // complete; see the `onboardingComplete` flag in
        // creators.routes.ts.
        create: { displayName },
      },
      externalAccounts: {
        create: { provider: "GOOGLE", providerUserId: identity.sub, email: identity.email },
      },
    },
  });

  return { user: toSafeUser(user), created: true };
}
