import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { SOCIAL_ACCOUNT_METRICS_INCLUDE } from "../social/social.service.js";
import { getOwnReferralInfo } from "../referrals/referrals.service.js";
import { listParticipationsForCreator } from "../campaigns/participants.service.js";
import type { ListCreatorsQuery } from "./creators-directory.schemas.js";

/**
 * Admin creator discovery — search, filter, and the creator detail view
 * (profile, social accounts + their metric history, referral info,
 * campaign participation). Every piece of data returned here was already
 * admin-visible before Phase 5 (full creator profile, full social account
 * list) or is reused unchanged from an existing self-service function
 * (`getOwnReferralInfo`, `listParticipationsForCreator`) — this module adds
 * search/filter/pagination and a single aggregated view, not new exposure.
 * Never computes or returns an engagement figure, score, or any other
 * fabricated metric.
 */
export async function listCreatorsForAdmin(filters: ListCreatorsQuery) {
  const where: Prisma.CreatorProfileWhereInput = {
    ...(filters.search
      ? {
          OR: [
            { displayName: { contains: filters.search, mode: "insensitive" } },
            { user: { email: { contains: filters.search, mode: "insensitive" } } },
          ],
        }
      : {}),
    ...(filters.countryRegion ? { countryRegion: { equals: filters.countryRegion, mode: "insensitive" } } : {}),
    ...(filters.platform ? { socialAccounts: { some: { platform: filters.platform } } } : {}),
    ...(filters.verificationStatus ? { socialAccounts: { some: { status: filters.verificationStatus } } } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.creatorProfile.findMany({
      where,
      include: { socialAccounts: true, user: { select: { email: true, isActive: true, createdAt: true } } },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.creatorProfile.count({ where }),
  ]);

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

export async function getCreatorDetailForAdmin(creatorProfileId: string) {
  const creator = await prisma.creatorProfile.findUnique({
    where: { id: creatorProfileId },
    include: {
      socialAccounts: { include: SOCIAL_ACCOUNT_METRICS_INCLUDE },
      user: { select: { email: true, isActive: true, createdAt: true } },
    },
  });
  if (!creator) throw new HttpError(404, "Creator not found.");

  const [referralInfo, participations] = await Promise.all([
    getOwnReferralInfo(creatorProfileId),
    listParticipationsForCreator(creatorProfileId),
  ]);

  return { creator, referralInfo, participations };
}
