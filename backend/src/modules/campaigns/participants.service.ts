import type { CampaignParticipant, Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { getCampaignOrThrow } from "./campaigns.service.js";

/** Admin directly assigns a creator to a campaign without an application (requirement K). */
export async function assignParticipant(
  campaignId: string,
  creatorProfileId: string,
  addedByUserId: string,
): Promise<CampaignParticipant> {
  const campaign = await getCampaignOrThrow(campaignId);

  const creator = await prisma.creatorProfile.findUnique({ where: { id: creatorProfileId } });
  if (!creator) throw new HttpError(400, "Creator not found.");

  if (campaign.participantLimit !== null) {
    const activeCount = await prisma.campaignParticipant.count({
      where: { campaignId, status: "ACTIVE" },
    });
    if (activeCount >= campaign.participantLimit) {
      throw new HttpError(409, "This campaign has reached its participant limit.");
    }
  }

  try {
    const participant = await prisma.campaignParticipant.create({
      data: { campaignId, creatorProfileId, addedByUserId },
    });

    await writeAuditLog({
      actorUserId: addedByUserId,
      action: "CAMPAIGN_PARTICIPANT_ASSIGNED",
      targetType: "CampaignParticipant",
      targetId: participant.id,
      metadata: { campaignId, creatorProfileId, direct: true },
    });

    return participant;
  } catch (err) {
    if ((err as Prisma.PrismaClientKnownRequestError).code === "P2002") {
      throw new HttpError(409, "This creator is already assigned to this campaign.");
    }
    throw err;
  }
}

/** Soft-removal: flips status to REMOVED and preserves the row (and all its submissions) rather than deleting it, per requirement L. */
export async function removeParticipant(
  participantId: string,
  reason: string | undefined,
  actorUserId: string,
): Promise<CampaignParticipant> {
  const participant = await prisma.campaignParticipant.findUnique({ where: { id: participantId } });
  if (!participant) throw new HttpError(404, "Participant not found.");
  if (participant.status !== "ACTIVE") {
    throw new HttpError(409, "This participant is not currently active.");
  }

  const updated = await prisma.campaignParticipant.update({
    where: { id: participantId },
    data: { status: "REMOVED", removedAt: new Date(), removedReason: reason },
  });

  await writeAuditLog({
    actorUserId,
    action: "CAMPAIGN_PARTICIPANT_REMOVED",
    targetType: "CampaignParticipant",
    targetId: participantId,
    metadata: { reason },
  });

  return updated;
}

export async function listParticipantsForCampaign(campaignId: string) {
  return prisma.campaignParticipant.findMany({
    where: { campaignId },
    include: {
      creatorProfile: { select: { id: true, displayName: true, countryRegion: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function listParticipationsForCreator(creatorProfileId: string) {
  return prisma.campaignParticipant.findMany({
    where: { creatorProfileId },
    include: {
      campaign: { select: { id: true, title: true, slug: true, status: true, requiresBrandApproval: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

/** Used to check "is this creator an ACTIVE participant of this campaign" before allowing a submission. */
export async function findActiveParticipant(campaignId: string, creatorProfileId: string) {
  return prisma.campaignParticipant.findFirst({
    where: { campaignId, creatorProfileId, status: "ACTIVE" },
  });
}
