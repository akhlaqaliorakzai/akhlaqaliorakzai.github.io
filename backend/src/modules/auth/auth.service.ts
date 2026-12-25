import { prisma } from "../../db/prisma.js";
import { hashPassword, verifyPassword } from "../../utils/password.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { generateUniqueReferralCode } from "../referrals/referrals.service.js";
import type { RegisterCreatorInput } from "./auth.schemas.js";
import type { User } from "@prisma/client";

export interface SafeUser {
  id: string;
  email: string;
  role: User["role"];
}

export function toSafeUser(user: User): SafeUser {
  return { id: user.id, email: user.email, role: user.role };
}

export async function registerCreator(input: RegisterCreatorInput): Promise<SafeUser> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new HttpError(409, "An account with this email already exists.");
  }

  const passwordHash = await hashPassword(input.password);
  const referralCode = await generateUniqueReferralCode();

  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      role: "CREATOR",
      creatorProfile: {
        create: {
          displayName: input.name,
          countryRegion: input.countryRegion,
          referralCode,
          socialAccounts: {
            create: [
              {
                platform: "X",
                profileUrl: input.xProfileUrl,
                isRequired: true,
                status: "PROFILE_SUBMITTED",
              },
              ...input.optionalSocialAccounts.map((account) => ({
                platform: account.platform,
                profileUrl: account.profileUrl,
                isRequired: false,
                status: "PROFILE_SUBMITTED" as const,
              })),
            ],
          },
        },
      },
    },
  });

  return toSafeUser(user);
}

export async function authenticate(email: string, password: string): Promise<SafeUser | null> {
  const user = await prisma.user.findUnique({ where: { email } });
  // `passwordHash` is null for accounts that only ever signed up through an
  // external provider (Google) — there is no password to check, so this is
  // treated the same as "wrong password," never as a bypassable gap.
  if (!user || !user.isActive || !user.passwordHash) return null;

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) return null;

  return toSafeUser(user);
}

/**
 * Shared by all three roles — there is nothing Creator/Brand/Admin-specific
 * about changing a password, so this lives in the one auth module rather
 * than being duplicated per role.
 *
 * - If the account already has a password (`passwordHash` non-null):
 *   `currentPassword` is required and must verify, exactly like login.
 * - If it doesn't (a Google-only Creator — the only way this happens in
 *   this app): there is nothing to verify against, so this is "set a
 *   password for the first time," not "change" one — `currentPassword` is
 *   ignored even if sent.
 *
 * Session handling: every *other* session belonging to this user is
 * deleted directly from the `session` table (the same table
 * connect-pg-simple drives — see `middleware/session.ts`), scoped by the
 * `userId` each session's own JSON blob already carries. The session
 * making *this* request is explicitly excluded (`sid != currentSessionId`)
 * so the user isn't logged out by their own password change. Rationale: a
 * password change is frequently done *because* a user suspects another
 * session/device is compromised — leaving those sessions valid afterward
 * would defeat much of the point.
 */
export async function changePassword(
  userId: string,
  currentPassword: string | undefined,
  newPassword: string,
  currentSessionId: string,
): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

  if (user.passwordHash) {
    if (!currentPassword) {
      throw new HttpError(400, "Enter your current password.");
    }
    const valid = await verifyPassword(user.passwordHash, currentPassword);
    if (!valid) {
      throw new HttpError(401, "Current password is incorrect.");
    }
  }

  const newHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash: newHash } }),
    prisma.session.deleteMany({
      where: {
        sid: { not: currentSessionId },
        sess: { path: ["userId"], equals: userId },
      },
    }),
  ]);

  await writeAuditLog({
    actorUserId: userId,
    action: "PASSWORD_CHANGED",
    targetType: "User",
    targetId: userId,
  });
}
