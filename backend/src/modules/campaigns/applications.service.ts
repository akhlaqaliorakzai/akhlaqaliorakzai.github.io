import type { CampaignApplication, Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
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
    include: { campaign: true },
  });
  if (!application) throw new HttpError(404, "Application not found.");
  if (application.status !== "PENDING") {
    throw new HttpError(409, "This application has already been decided.");
  }

  if (decision === "ACCEPTED" && application.campaign.participantLimit !== null) {
    const activeCount = await prisma.campaignParticipant.count({
      where: { campaignId: application.campaignId, status: "ACTIVE" },
    });
    if (activeCount >= application.campaign.participantLimit) {
      throw new HttpError(409, "This campaign has reached its participant limit.");
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.campaignApplication.update({
      where: { id: applicationId },
      data: {
        status: decision,
        reviewedByUserId: reviewerUserId,
        reviewNote,
        reviewedAt: new Date(),
      },
    });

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

    return result;
  });

  await writeAuditLog({
    actorUserId: reviewerUserId,
    action: "CAMPAIGN_APPLICATION_DECIDED",
    targetType: "CampaignApplication",
    targetId: applicationId,
    metadata: { decision },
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

export async function listApplicationsForCreator(creatorProfileId: string) {
  return prisma.campaignApplication.findMany({
    where: { creatorProfileId },
    include: { campaign: { select: { id: true, title: true, slug: true, status: true } } },
    orderBy: { createdAt: "desc" },
  });
}
