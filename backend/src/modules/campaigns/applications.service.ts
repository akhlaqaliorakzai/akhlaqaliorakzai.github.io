import type { CampaignApplication, Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { createNotification } from "../../utils/notifications.js";
import { getCampaignOrThrow } from "./campaigns.service.js";

export async function applyToCampaign(
  campaignId: string,
  creatorProfileId: string,
  actorUserId: string,
  message: string | undefined,
): Promise<CampaignApplication> {
  const campaign = await getCampaignOrThrow(campaignId);

  if (campaign.status !== "ACTIVE") {
    throw new HttpError(409, "This campaign is not currently accepting applications.");
  }
  if (campaign.applicationDeadline && campaign.applicationDeadline.getTime() < Date.now()) {
    throw new HttpError(409, "The application deadline for this campaign has passed.");
  }

  try {
    const application = await prisma.campaignApplication.create({
      data: { campaignId, creatorProfileId, message },
    });

    await writeAuditLog({
      actorUserId,
      action: "CAMPAIGN_APPLICATION_SUBMITTED",
      targetType: "CampaignApplication",
      targetId: application.id,
      metadata: { campaignId, creatorProfileId },
    });

    return application;
  } catch (err) {
    if ((err as Prisma.PrismaClientKnownRequestError).code === "P2002") {
      throw new HttpError(409, "You have already applied to this campaign.");
    }
    throw err;
  }
}

export async function withdrawApplication(
  applicationId: string,
  creatorProfileId: string,
  actorUserId: string,
): Promise<void> {
  const application = await prisma.campaignApplication.findUnique({ where: { id: applicationId } });
  if (!application || application.creatorProfileId !== creatorProfileId) {
    throw new HttpError(404, "Application not found.");
  }
  if (application.status !== "PENDING") {
    throw new HttpError(409, "Only a pending application can be withdrawn.");
  }

  await prisma.campaignApplication.update({
    where: { id: applicationId },
    data: { status: "WITHDRAWN", withdrawnAt: new Date() },
  });

  await writeAuditLog({
    actorUserId,
    action: "CAMPAIGN_APPLICATION_WITHDRAWN",
    targetType: "CampaignApplication",
    targetId: applicationId,
  });
}

export async function decideApplication(
  applicationId: string,
  decision: "ACCEPTED" | "REJECTED",
  reviewNote: string | undefined,
  reviewerUserId: string,
): Promise<CampaignApplication> {
  const application = await prisma.campaignApplication.findUnique({
    where: { id: applicationId },
    include: { campaign: true, creatorProfile: { select: { userId: true } } },
  });
  if (!application) throw new HttpError(404, "Application not found.");
  if (application.status !== "PENDING") {
    throw new HttpError(409, "This application has already been decided.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Concurrency-safe participant-limit enforcement: lock the campaign's
    // own row *before* counting participants, inside this same
    // transaction. Under Postgres's default READ COMMITTED isolation, two
    // concurrent transactions each doing a plain SELECT count() would both
    // see the same pre-acceptance count and could both pass the check
    // before either commits its INSERT — exceeding the limit. SELECT ...
    // FOR UPDATE forces the second transaction to block until the first
    // one commits (or rolls back) and releases the lock, so the second
    // transaction's count query only runs after the first transaction's
    // new CampaignParticipant row is already visible to it. Scoped to this
    // one campaign's row — a different campaign's concurrent decisions are
    // never blocked by this. No schema change needed; this is a row lock
    // acquired at query time, not a new column/constraint.
    if (decision === "ACCEPTED" && application.campaign.participantLimit !== null) {
      await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${application.campaignId} FOR UPDATE`;

      const activeCount = await tx.campaignParticipant.count({
        where: { campaignId: application.campaignId, status: "ACTIVE" },
      });
      if (activeCount >= application.campaign.participantLimit) {
        throw new HttpError(409, "This campaign has reached its participant limit.");
      }
    }

    // Guarded on `status: "PENDING"` as part of the WHERE itself — not just
    // the plain read-then-check above — so a second request racing this
    // one concurrently can affect at most one row between them. The read
    // above is only a fast-path rejection (avoids the participant-limit
    // count for an obviously-already-decided application); this is the
    // real, atomic guarantee.
    const { count } = await tx.campaignApplication.updateMany({
      where: { id: applicationId, status: "PENDING" },
      data: {
        status: decision,
        reviewedByUserId: reviewerUserId,
        reviewNote,
        reviewedAt: new Date(),
      },
    });
    if (count === 0) {
      throw new HttpError(409, "This application has already been decided.");
    }

    if (decision === "ACCEPTED") {
      await tx.campaignParticipant.create({
        data: {
          campaignId: application.campaignId,
          creatorProfileId: application.creatorProfileId,
          applicationId: application.id,
          addedByUserId: reviewerUserId,
        },
      });
    }

    return tx.campaignApplication.findUniqueOrThrow({ where: { id: applicationId } });
  });

  await writeAuditLog({
    actorUserId: reviewerUserId,
    action: "CAMPAIGN_APPLICATION_DECIDED",
    targetType: "CampaignApplication",
    targetId: applicationId,
    metadata: { decision },
  });

  // Fires only once the transaction above has actually committed — never
  // the reviewer's own `reviewNote` or any other private reviewer detail,
  // just the fact of the decision and which campaign it was for.
  await createNotification({
    userId: application.creatorProfile.userId,
    type: decision === "ACCEPTED" ? "APPLICATION_ACCEPTED" : "APPLICATION_REJECTED",
    title: decision === "ACCEPTED" ? "Your application was accepted" : "Your application was not accepted",
    body: application.campaign.title,
    targetType: "CampaignApplication",
    targetId: applicationId,
  });

  return updated;
}

export interface ListApplicationsFilters {
  campaignId?: string;
  status?: "PENDING" | "ACCEPTED" | "REJECTED" | "WITHDRAWN";
  page: number;
  pageSize: number;
}

export async function listApplicationsForAdmin(filters: ListApplicationsFilters) {
  const where: Prisma.CampaignApplicationWhereInput = {
    ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.campaignApplication.findMany({
      where,
      include: {
        campaign: { select: { id: true, title: true, slug: true } },
        creatorProfile: { select: { id: true, displayName: true, countryRegion: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.campaignApplication.count({ where }),
  ]);

  return { items, page: filters.page, pageSize: filters.pageSize, total, totalPages: Math.max(1, Math.ceil(total / filters.pageSize)) };
}

/**
 * Deliberately an explicit `select`, not `include` — `reviewNote` and
 * `reviewedByUserId` are internal review-process fields the Admin team
 * leaves on an application when deciding it, and must never reach the
 * applicant themselves (see docs/CREATOR_PORTAL_IMPLEMENTATION_PLAN.md
 * item 6 / C12-PD11 — "not shown to creators, remains undecided"). An
 * `include` here would return every scalar field by default, silently
 * leaking them into this creator-facing response regardless of what the
 * frontend chooses to render.
 */
export async function listApplicationsForCreator(creatorProfileId: string) {
  return prisma.campaignApplication.findMany({
    where: { creatorProfileId },
    select: {
      id: true,
      campaignId: true,
      creatorProfileId: true,
      status: true,
      message: true,
      reviewedAt: true,
      withdrawnAt: true,
      createdAt: true,
      updatedAt: true,
      campaign: { select: { id: true, title: true, slug: true, status: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}
