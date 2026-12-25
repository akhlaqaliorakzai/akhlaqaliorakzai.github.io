import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { generateReferralCode } from "../../utils/referral-code.js";
import type { ListReferralsQuery } from "./referrals.schemas.js";

/**
 * Only records *who referred whom* — no commission amount is calculated
 * or stored anywhere in this module. See docs/OPEN_CLIENT_QUESTIONS.md
 * §19 for why: the eligibility/percentage rules behind the client's 5%
 * creator-referral example are still unconfirmed.
 */

/** Small, bounded retry loop — same pattern as campaigns.service.ts's generateUniqueSlug. */
export async function generateUniqueReferralCode(): Promise<string> {
  let candidate = generateReferralCode();
  while (await prisma.creatorProfile.findUnique({ where: { referralCode: candidate }, select: { id: true } })) {
    candidate = generateReferralCode();
  }
  return candidate;
}

export async function getOwnReferralInfo(creatorProfileId: string) {
  return prisma.creatorProfile.findUniqueOrThrow({
    where: { id: creatorProfileId },
    select: {
      referralCode: true,
      referredBy: {
        select: {
          status: true,
          createdAt: true,
          referrer: { select: { id: true, displayName: true } },
        },
      },
      referralsMade: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          createdAt: true,
          referred: { select: { id: true, displayName: true } },
        },
      },
      // Brands this creator was credited with referring — set only by an
      // Admin at brand-invitation time (see invitations.service.ts), never
      // by the creator themselves. Still scoped to `where: { id:
      // creatorProfileId }` above, so a creator can only ever see their
      // own credits. No amount/commission field is selected — BrandProfile
      // has none to select; this is relationship record-keeping only, same
      // as `referralsMade` above.
      brandReferrals: {
        orderBy: { createdAt: "desc" },
        select: { id: true, companyName: true, createdAt: true },
      },
    },
  });
}

export async function redeemReferralCode(creatorProfileId: string, code: string, actorUserId: string) {
  const existingAttribution = await prisma.creatorReferral.findUnique({
    where: { referredCreatorId: creatorProfileId },
  });
  if (existingAttribution) {
    throw new HttpError(409, "You've already been attributed to a referrer.");
  }

  const referrer = await prisma.creatorProfile.findUnique({ where: { referralCode: code } });
  if (!referrer) {
    throw new HttpError(404, "That referral code doesn't exist.");
  }
  if (referrer.id === creatorProfileId) {
    throw new HttpError(400, "You can't refer yourself.");
  }

  // Blocks the mutual-referral loop (B redeeming A's code when A was
  // already referred by B) — a conflicting relationship even though
  // neither individual row would be a literal duplicate.
  const referrerWasReferredByMe = await prisma.creatorReferral.findFirst({
    where: { referredCreatorId: referrer.id, referrerCreatorId: creatorProfileId },
  });
  if (referrerWasReferredByMe) {
    throw new HttpError(409, "This referral would create a conflicting relationship.");
  }

  try {
    const referral = await prisma.creatorReferral.create({
      data: { referrerCreatorId: referrer.id, referredCreatorId: creatorProfileId },
    });

    await writeAuditLog({
      actorUserId,
      action: "CREATOR_REFERRAL_RECORDED",
      targetType: "CreatorReferral",
      targetId: referral.id,
      metadata: { referrerCreatorId: referrer.id, referredCreatorId: creatorProfileId },
    });

    return referral;
  } catch (err) {
    // A concurrent redemption attempt from the same creator (double-click,
    // two tabs) races on the referredCreatorId unique constraint — resolve
    // it the same way Phase 3's Google sign-in race was fixed: a clean,
    // honest error, never an uncaught 500.
    if ((err as Prisma.PrismaClientKnownRequestError).code === "P2002") {
      throw new HttpError(409, "You've already been attributed to a referrer.");
    }
    throw err;
  }
}

export async function listReferralsForAdmin(filters: ListReferralsQuery) {
  const where: Prisma.CreatorReferralWhereInput = filters.status ? { status: filters.status } : {};

  const [items, total] = await prisma.$transaction([
    prisma.creatorReferral.findMany({
      where,
      include: {
        referrer: { select: { id: true, displayName: true } },
        referred: { select: { id: true, displayName: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.creatorReferral.count({ where }),
  ]);

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

export async function revokeReferral(referralId: string, reason: string | undefined, actorUserId: string) {
  const referral = await prisma.creatorReferral.findUnique({ where: { id: referralId } });
  if (!referral) throw new HttpError(404, "Referral not found.");
  if (referral.status === "REVOKED") {
    throw new HttpError(409, "This referral has already been revoked.");
  }

  const updated = await prisma.creatorReferral.update({
    where: { id: referralId },
    data: { status: "REVOKED", revokedByUserId: actorUserId, revokedReason: reason, revokedAt: new Date() },
  });

  await writeAuditLog({
    actorUserId,
    action: "CREATOR_REFERRAL_REVOKED",
    targetType: "CreatorReferral",
    targetId: referralId,
    metadata: { reason },
  });

  return updated;
}
