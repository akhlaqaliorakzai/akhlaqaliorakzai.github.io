import type { Prisma, SubmissionStatus } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { findActiveParticipant } from "./participants.service.js";
import {
  canResubmit,
  resolveAdminDecision,
  resolveBrandDecision,
  type AdminDecisionAction,
  type BrandDecisionAction,
} from "./submission-lifecycle.js";
import type { z } from "zod";
import type { createSubmissionSchema } from "./campaigns.schemas.js";

type CreateSubmissionInput = z.infer<typeof createSubmissionSchema>;

const SUBMISSION_INCLUDE = {
  versions: { orderBy: { versionNumber: "desc" as const } },
  reviews: { orderBy: { createdAt: "desc" as const } },
  deliverable: { select: { id: true, title: true, platform: true, dueDate: true } },
  participant: {
    select: {
      id: true,
      creatorProfileId: true,
      creatorProfile: { select: { displayName: true } },
    },
  },
  campaign: { select: { id: true, title: true, slug: true, requiresBrandApproval: true, brandId: true } },
};

/**
 * Creates the first version of a submission, or — if the existing one is in
 * CHANGES_REQUESTED — adds a new version and moves it back to SUBMITTED.
 * Anything else (already SUBMITTED, BRAND_REVIEW, APPROVED, REJECTED) is
 * rejected: there is exactly one way to add a version to an in-flight or
 * decided submission, and it's this resubmit path from CHANGES_REQUESTED.
 */
export async function submitOrResubmit(
  campaignId: string,
  creatorProfileId: string,
  actorUserId: string,
  input: CreateSubmissionInput,
) {
  const participant = await findActiveParticipant(campaignId, creatorProfileId);
  if (!participant) {
    throw new HttpError(403, "You are not an active participant of this campaign.");
  }

  const deliverable = await prisma.campaignDeliverable.findUnique({ where: { id: input.deliverableId } });
  if (!deliverable || deliverable.campaignId !== campaignId) {
    throw new HttpError(400, "This deliverable does not belong to this campaign.");
  }

  const existing = await prisma.submission.findUnique({
    where: { participantId_deliverableId: { participantId: participant.id, deliverableId: input.deliverableId } },
    include: { versions: true },
  });

  if (existing && !canResubmit(existing.status)) {
    throw new HttpError(409, "This deliverable already has a submission in progress or decided.");
  }

  const result = await prisma.$transaction(async (tx) => {
    if (!existing) {
      return tx.submission.create({
        data: {
          campaignId,
          participantId: participant.id,
          deliverableId: input.deliverableId,
          status: "SUBMITTED",
          versions: {
            create: {
              versionNumber: 1,
              postUrl: input.postUrl,
              platform: input.platform,
              caption: input.caption,
              notes: input.notes,
            },
          },
        },
        include: SUBMISSION_INCLUDE,
      });
    }

    const nextVersionNumber = existing.versions.length + 1;
    await tx.submissionVersion.create({
      data: {
        submissionId: existing.id,
        versionNumber: nextVersionNumber,
        postUrl: input.postUrl,
        platform: input.platform,
        caption: input.caption,
        notes: input.notes,
      },
    });

    return tx.submission.update({
      where: { id: existing.id },
      data: { status: "SUBMITTED" },
      include: SUBMISSION_INCLUDE,
    });
  });

  await writeAuditLog({
    actorUserId,
    action: existing ? "SUBMISSION_RESUBMITTED" : "SUBMISSION_CREATED",
    targetType: "Submission",
    targetId: result.id,
    metadata: { campaignId, deliverableId: input.deliverableId },
  });

  return result;
}

export async function adminReviewSubmission(
  submissionId: string,
  action: AdminDecisionAction,
  comments: string | undefined,
  reviewerUserId: string,
) {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: { campaign: { select: { requiresBrandApproval: true } } },
  });
  if (!submission) throw new HttpError(404, "Submission not found.");

  const resolution = resolveAdminDecision(submission.status, action, submission.campaign.requiresBrandApproval);
  if (!resolution) {
    throw new HttpError(409, "This action is not valid for the submission's current status.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.submission.update({
      where: { id: submissionId },
      data: { status: resolution.nextStatus },
      include: SUBMISSION_INCLUDE,
    });

    await tx.submissionReview.create({
      data: {
        submissionId,
        reviewerUserId,
        reviewerRole: "ADMIN",
        decision: resolution.reviewDecision,
        comments,
        previousStatus: submission.status,
        newStatus: resolution.nextStatus,
      },
    });

    return result;
  });

  await writeAuditLog({
    actorUserId: reviewerUserId,
    action: "SUBMISSION_REVIEWED",
    targetType: "Submission",
    targetId: submissionId,
    metadata: { reviewerRole: "ADMIN", action, from: submission.status, to: resolution.nextStatus },
  });

  return updated;
}

/** `brandId` here is always the authenticated brand's own id (from the session-derived BrandProfile), never client-supplied — this is the ownership check that stops Brand A from reviewing Brand B's submission. */
export async function brandReviewSubmission(
  submissionId: string,
  action: BrandDecisionAction,
  comments: string | undefined,
  reviewerUserId: string,
  brandId: string,
) {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: { campaign: { select: { brandId: true } } },
  });
  if (!submission || submission.campaign.brandId !== brandId) {
    throw new HttpError(404, "Submission not found.");
  }

  const resolution = resolveBrandDecision(submission.status, action);
  if (!resolution) {
    throw new HttpError(409, "This action is not valid for the submission's current status.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.submission.update({
      where: { id: submissionId },
      data: { status: resolution.nextStatus },
      include: SUBMISSION_INCLUDE,
    });

    await tx.submissionReview.create({
      data: {
        submissionId,
        reviewerUserId,
        reviewerRole: "BRAND",
        decision: resolution.reviewDecision,
        comments,
        previousStatus: submission.status,
        newStatus: resolution.nextStatus,
      },
    });

    return result;
  });

  await writeAuditLog({
    actorUserId: reviewerUserId,
    action: "SUBMISSION_REVIEWED",
    targetType: "Submission",
    targetId: submissionId,
    metadata: { reviewerRole: "BRAND", action, from: submission.status, to: resolution.nextStatus },
  });

  return updated;
}

export interface ListSubmissionsFilters {
  campaignId?: string;
  status?: SubmissionStatus;
  page: number;
  pageSize: number;
}

function paginateArgs(page: number, pageSize: number) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}
function toPage<T>(items: T[], total: number, page: number, pageSize: number) {
  return { items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function listSubmissionsForAdmin(filters: ListSubmissionsFilters) {
  const where: Prisma.SubmissionWhereInput = {
    ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.submission.findMany({
      where,
      include: SUBMISSION_INCLUDE,
      orderBy: { updatedAt: "desc" },
      ...paginateArgs(filters.page, filters.pageSize),
    }),
    prisma.submission.count({ where }),
  ]);
  return toPage(items, total, filters.page, filters.pageSize);
}

export async function listSubmissionsForBrand(brandId: string, filters: ListSubmissionsFilters) {
  const where: Prisma.SubmissionWhereInput = {
    campaign: { brandId },
    ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.submission.findMany({
      where,
      include: SUBMISSION_INCLUDE,
      orderBy: { updatedAt: "desc" },
      ...paginateArgs(filters.page, filters.pageSize),
    }),
    prisma.submission.count({ where }),
  ]);
  return toPage(items, total, filters.page, filters.pageSize);
}

export async function listSubmissionsForCreator(creatorProfileId: string) {
  return prisma.submission.findMany({
    where: { participant: { creatorProfileId } },
    include: SUBMISSION_INCLUDE,
    orderBy: { updatedAt: "desc" },
  });
}

/** Ownership check used by the single-submission detail route — a creator may only read their own submission's thread. */
export async function getSubmissionForCreatorOrThrow(submissionId: string, creatorProfileId: string) {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: SUBMISSION_INCLUDE,
  });
  if (!submission || submission.participant.creatorProfileId !== creatorProfileId) {
    throw new HttpError(404, "Submission not found.");
  }
  return submission;
}
