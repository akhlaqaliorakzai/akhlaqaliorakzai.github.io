import type { Campaign } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { createNotification, notifyAdmins } from "../../utils/notifications.js";
import { generateUniqueSlug } from "./campaigns.service.js";
import {
  canBrandEditCampaign,
  canSubmitForReview,
  canWithdrawReview,
  resolveAdminCampaignDecision,
  type AdminCampaignDecisionAction,
} from "./campaign-review-lifecycle.js";
import type { CreateBrandCampaignInput, UpdateBrandCampaignInput } from "./campaigns.schemas.js";

/**
 * Every function below takes `brandId` resolved from the caller's own
 * session (never from a URL param or body) and uses it as the ownership
 * check — same pattern as submissions.service.ts's `brandReviewSubmission`.
 * A mismatch is reported as 404, not 403, so a brand probing another
 * brand's campaign id can't distinguish "not mine" from "doesn't exist".
 */
async function getOwnDraftCampaignOrThrow(campaignId: string, brandId: string): Promise<Campaign> {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign || campaign.brandId !== brandId) {
    throw new HttpError(404, "Campaign not found.");
  }
  return campaign;
}

export async function createDraftCampaign(
  input: CreateBrandCampaignInput,
  brandId: string,
  createdByUserId: string,
): Promise<Campaign> {
  const slug = await generateUniqueSlug(input.title);

  const campaign = await prisma.campaign.create({
    data: {
      brandId,
      createdByUserId,
      title: input.title,
      slug,
      description: input.description ?? null,
      objective: input.objective ?? null,
      status: "DRAFT",
      reviewStatus: "DRAFT",
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      applicationDeadline: input.applicationDeadline ?? null,
      requirements: input.requirements,
      eligibilityCriteria: input.eligibilityCriteria,
      targetPlatforms: input.targetPlatforms,
      deliverableSummary: input.deliverableSummary ?? null,
      referenceLinks: input.referenceLinks,
      budgetAmount: input.budgetAmount ?? null,
      currency: input.currency,
      participantLimit: input.participantLimit ?? null,
      submissionInstructions: input.submissionInstructions ?? null,
      // requiresBrandApproval stays at its schema default (false) — Admin-only, set later if at all.
    },
  });

  await writeAuditLog({
    actorUserId: createdByUserId,
    action: "CAMPAIGN_CREATED",
    targetType: "Campaign",
    targetId: campaign.id,
    metadata: { title: campaign.title, status: campaign.status, reviewStatus: campaign.reviewStatus },
  });

  return campaign;
}

export async function updateDraftCampaign(
  campaignId: string,
  input: UpdateBrandCampaignInput,
  brandId: string,
  actorUserId: string,
): Promise<Campaign> {
  const existing = await getOwnDraftCampaignOrThrow(campaignId, brandId);

  if (!canBrandEditCampaign(existing.reviewStatus)) {
    throw new HttpError(
      409,
      "This campaign cannot be edited while it is pending review, approved, or rejected.",
    );
  }

  const campaign = await prisma.campaign.update({
    where: { id: campaignId },
    data: input,
  });

  await writeAuditLog({
    actorUserId,
    action: "CAMPAIGN_UPDATED",
    targetType: "Campaign",
    targetId: campaign.id,
  });

  return campaign;
}

/**
 * Minimum information required before a Brand can send a campaign into
 * Admin's review queue (requirement: "at minimum evaluate campaign name,
 * objective, description, target platforms and deliverables"). Checked here
 * — not at draft-creation or every edit — so a Brand genuinely can save an
 * incomplete, bare "title only" draft and come back to it later.
 */
async function getMissingFieldsForReview(campaign: Campaign): Promise<string[]> {
  const missing: string[] = [];
  if (!campaign.title || campaign.title.trim().length < 3) missing.push("campaign name");
  if (!campaign.objective || campaign.objective.trim().length < 5) missing.push("objective");
  if (!campaign.description || campaign.description.trim().length < 10) missing.push("description");
  if (!campaign.targetPlatforms || campaign.targetPlatforms.length === 0) missing.push("at least one target platform");

  const deliverableCount = await prisma.campaignDeliverable.count({ where: { campaignId: campaign.id } });
  if (deliverableCount < 1) missing.push("at least one deliverable");

  return missing;
}

export async function submitCampaignForReview(
  campaignId: string,
  brandId: string,
  actorUserId: string,
): Promise<Campaign> {
  const existing = await getOwnDraftCampaignOrThrow(campaignId, brandId);

  if (!canSubmitForReview(existing.reviewStatus)) {
    throw new HttpError(409, "This campaign cannot be submitted for review in its current state.");
  }

  const missing = await getMissingFieldsForReview(existing);
  if (missing.length > 0) {
    throw new HttpError(400, `Before submitting for review, add: ${missing.join(", ")}.`);
  }

  const campaign = await prisma.campaign.update({
    where: { id: campaignId },
    data: { reviewStatus: "PENDING_REVIEW" },
  });

  await writeAuditLog({
    actorUserId,
    action: "CAMPAIGN_SUBMITTED_FOR_REVIEW",
    targetType: "Campaign",
    targetId: campaign.id,
    metadata: { previousReviewStatus: existing.reviewStatus },
  });

  await notifyAdmins({
    type: "CAMPAIGN_SUBMITTED_FOR_REVIEW",
    title: "New campaign submitted for review",
    body: campaign.title,
    targetType: "Campaign",
    targetId: campaign.id,
  });

  return campaign;
}

export async function withdrawCampaignReview(
  campaignId: string,
  brandId: string,
  actorUserId: string,
): Promise<Campaign> {
  const existing = await getOwnDraftCampaignOrThrow(campaignId, brandId);

  if (!canWithdrawReview(existing.reviewStatus)) {
    throw new HttpError(409, "This campaign is not currently pending review.");
  }

  const campaign = await prisma.campaign.update({
    where: { id: campaignId },
    data: { reviewStatus: "DRAFT" },
  });

  await writeAuditLog({
    actorUserId,
    action: "CAMPAIGN_REVIEW_WITHDRAWN",
    targetType: "Campaign",
    targetId: campaign.id,
  });

  return campaign;
}

export async function adminReviewCampaign(
  campaignId: string,
  action: AdminCampaignDecisionAction,
  comments: string | undefined,
  reviewerUserId: string,
): Promise<Campaign> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { brand: { select: { userId: true } } },
  });
  if (!campaign) throw new HttpError(404, "Campaign not found.");

  const resolution = resolveAdminCampaignDecision(campaign.reviewStatus, action);
  if (!resolution) {
    throw new HttpError(409, "This action is not valid for the campaign's current review state.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.campaign.update({
      where: { id: campaignId },
      data: { reviewStatus: resolution.nextStatus },
    });

    await tx.campaignReview.create({
      data: {
        campaignId,
        reviewerUserId,
        decision: resolution.reviewDecision,
        comments,
        previousStatus: campaign.reviewStatus!,
        newStatus: resolution.nextStatus,
      },
    });

    return result;
  });

  await writeAuditLog({
    actorUserId: reviewerUserId,
    action: "CAMPAIGN_REVIEWED",
    targetType: "Campaign",
    targetId: campaignId,
    metadata: { action, from: campaign.reviewStatus, to: resolution.nextStatus },
  });

  const REVIEW_NOTIFICATION_TITLE: Record<AdminCampaignDecisionAction, string> = {
    APPROVE: "Your campaign was approved",
    REJECT: "Your campaign was not approved",
    REQUEST_CHANGES: "Changes were requested on your campaign",
  };
  await createNotification({
    userId: campaign.brand.userId,
    type: "CAMPAIGN_REVIEWED",
    title: REVIEW_NOTIFICATION_TITLE[action],
    body: campaign.title,
    targetType: "Campaign",
    targetId: campaignId,
  });

  return updated;
}

/** Full review history for one campaign — every row here is an Admin decision addressed directly to the brand that owns the campaign, so (unlike SubmissionReview) there is no "private round" to filter out. Only ever called from the admin and brand campaign-detail routes, never the creator-facing one (a brand-authored campaign only becomes visible to creators once ACTIVE, at which point its review history is no longer any creator's business). */
export async function listCampaignReviewHistory(campaignId: string) {
  return prisma.campaignReview.findMany({
    where: { campaignId },
    include: { reviewer: { select: { email: true } } },
    orderBy: { createdAt: "desc" },
  });
}
