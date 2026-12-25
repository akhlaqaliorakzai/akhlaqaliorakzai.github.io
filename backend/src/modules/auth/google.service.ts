import { OAuth2Client } from "google-auth-library";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { env } from "../../config/env.js";
import { writeAuditLog } from "../../utils/audit.js";
import { generateUniqueReferralCode } from "../referrals/referrals.service.js";
import { toSafeUser, type SafeUser } from "./auth.service.js";

function isUniqueConstraintViolation(err: unknown): boolean {
  return (err as Prisma.PrismaClientKnownRequestError)?.code === "P2002";
}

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
 * Called only after a `P2002` on an `ExternalAuthAccount`/`User` create for
 * this exact identity — i.e. another request for the *same* Google subject
 * won the race and committed first (double-click, two tabs, or two requests
 * arriving close together). Re-fetches the now-existing link rather than
 * letting the loser of the race see a raw 500: since `providerUserId` is
 * this identity's own `sub` claim, any row found by that key is necessarily
 * the one the other request just created for this same sign-in — there is
 * no other identity it could belong to.
 *
 * `expectedUserId`, when given (the linking path only), is an extra check
 * that the row which won the race really did attach to the same existing
 * Creator we were trying to link to, not some unrelated account — belt and
 * suspenders against a conflict that turns out not to be the race we
 * expected.
 */
async function resolveGoogleIdentityRaceOrThrow(
  identity: GoogleIdentity,
  expectedUserId?: string,
): Promise<{ user: SafeUser; created: boolean }> {
  const link = await prisma.externalAuthAccount.findUnique({
    where: { provider_providerUserId: { provider: "GOOGLE", providerUserId: identity.sub } },
    include: { user: true },
  });

  if (!link || (expectedUserId && link.userId !== expectedUserId)) {
    // The conflict wasn't actually "the same sign-in, twice" (e.g. the
    // email collided with some unrelated change made in the meantime) —
    // don't guess at who this is; surface a clean, safe error instead of
    // either a raw 500 or silently signing into the wrong account.
    throw new HttpError(
      409,
      "This sign-in could not be completed due to a conflicting account change. Please try again.",
    );
  }
  if (!link.user.isActive) {
    throw new HttpError(403, "This account has been deactivated.");
  }

  return { user: toSafeUser(link.user), created: false };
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
 *
 * Both of the writes below (link-to-existing, create-brand-new) are
 * wrapped against `P2002` — a concurrent duplicate request for the exact
 * same Google subject (double-click, two tabs, near-simultaneous retries)
 * is resolved by re-reading what the winning request committed, never by
 * letting the DB's unique constraint surface as an uncaught 500. The
 * constraint itself is what actually prevents a duplicate account either
 * way; this only changes what the *loser* of the race sees.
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

    try {
      await prisma.externalAuthAccount.create({
        data: {
          userId: existingUserByEmail.id,
          provider: "GOOGLE",
          providerUserId: identity.sub,
          email: identity.email,
        },
      });
    } catch (err) {
      if (isUniqueConstraintViolation(err)) {
        return resolveGoogleIdentityRaceOrThrow(identity, existingUserByEmail.id);
      }
      throw err;
    }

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

  const referralCode = await generateUniqueReferralCode();

  try {
    const user = await prisma.user.create({
      data: {
        email: identity.email,
        passwordHash: null,
        role: "CREATOR",
        creatorProfile: {
          // countryRegion intentionally omitted (stays null) — Google
          // doesn't provide it, and onboarding is never silently treated as
          // complete. `GET /api/auth/me` reports `onboardingComplete: false`
          // for this account until country/region + an X profile are added
          // (see creators/onboarding.ts) — the frontend's RouteGuard then
          // redirects every /app/creator/* route except the profile page
          // itself to that profile page until it's done, so this new
          // account never gets unrestricted portal access with missing
          // required information.
          create: { displayName, referralCode },
        },
        externalAccounts: {
          create: { provider: "GOOGLE", providerUserId: identity.sub, email: identity.email },
        },
      },
    });

    return { user: toSafeUser(user), created: true };
  } catch (err) {
    if (isUniqueConstraintViolation(err)) {
      return resolveGoogleIdentityRaceOrThrow(identity);
    }
    throw err;
  }
}
