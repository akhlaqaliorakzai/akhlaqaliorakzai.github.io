import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { getCampaignOrThrow } from "./campaigns.service.js";
import type { z } from "zod";
import type { createDeliverableSchema, updateDeliverableSchema } from "./campaigns.schemas.js";

type CreateDeliverableInput = z.infer<typeof createDeliverableSchema>;
type UpdateDeliverableInput = z.infer<typeof updateDeliverableSchema>;

export async function createDeliverable(
  campaignId: string,
  input: CreateDeliverableInput,
  actorUserId: string,
) {
  await getCampaignOrThrow(campaignId);

  const deliverable = await prisma.campaignDeliverable.create({
    data: {
      campaignId,
      title: input.title,
      description: input.description ?? null,
      platform: input.platform ?? null,
      instructions: input.instructions ?? null,
      dueDate: input.dueDate ?? null,
      sortOrder: input.sortOrder,
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "CAMPAIGN_DELIVERABLE_CREATED",
    targetType: "CampaignDeliverable",
    targetId: deliverable.id,
    metadata: { campaignId },
  });

  return deliverable;
}

export async function updateDeliverable(
  deliverableId: string,
  input: UpdateDeliverableInput,
  actorUserId: string,
) {
  const existing = await prisma.campaignDeliverable.findUnique({ where: { id: deliverableId } });
  if (!existing) throw new HttpError(404, "Deliverable not found.");

  const deliverable = await prisma.campaignDeliverable.update({
    where: { id: deliverableId },
    data: input,
  });

  await writeAuditLog({
    actorUserId,
    action: "CAMPAIGN_DELIVERABLE_UPDATED",
    targetType: "CampaignDeliverable",
    targetId: deliverable.id,
  });

  return deliverable;
}

export async function listDeliverablesForCampaign(campaignId: string) {
  return prisma.campaignDeliverable.findMany({
    where: { campaignId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}
