import { prisma } from "../../db/prisma.js";
import { hashPassword, verifyPassword } from "../../utils/password.js";
import { HttpError } from "../../middleware/error-handler.js";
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
