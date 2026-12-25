import type { Prisma, SocialPlatform } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { createNotification } from "../../utils/notifications.js";
import { fetchYoutubeChannelStats, parseYoutubeChannelRef } from "./youtube.service.js";
import type { ListSocialMetricsQuery, SubmitSocialMetricsInput } from "./social.schemas.js";

/** A creator can trigger at most one real sync per platform per hour — self-limiting against the shared daily API quota, not a security control. */
const SYNC_COOLDOWN_MS = 60 * 60 * 1000;

/**
 * Single source of truth for "how a social account's submission history
 * nests under it" — shared by `listOwnSocialAccounts` below and by
 * `GET/PATCH /api/creators/me` (creators.routes.ts), which both need the
 * exact same shape. Capped at 10 most-recent submissions per account,
 * same as before; a creator can still see full per-platform history via
 * `GET /me/social-accounts/:platform/metrics` if they ever have more.
 */
export const SOCIAL_ACCOUNT_METRICS_INCLUDE = {
  metricSubmissions: {
    orderBy: { createdAt: "desc" },
    take: 10,
  },
} satisfies Prisma.CreatorSocialAccountInclude;

/**
 * Create or update a creator's own social profile link for one platform.
 * `isRequired` is derived (true only for X, matching registration's rule
 * — see auth.service.ts#registerCreator) rather than accepted from the
 * client, so a creator can never mark their own account "required" or
 * not.
 */
export async function upsertSocialAccount(creatorProfileId: string, platform: SocialPlatform, profileUrl: string) {
  return prisma.creatorSocialAccount.upsert({
    where: { creatorProfileId_platform: { creatorProfileId, platform } },
    create: { creatorProfileId, platform, profileUrl, isRequired: platform === "X" },
    update: { profileUrl },
  });
}

export async function listOwnSocialAccounts(creatorProfileId: string) {
  return prisma.creatorSocialAccount.findMany({
    where: { creatorProfileId },
    include: SOCIAL_ACCOUNT_METRICS_INCLUDE,
    orderBy: { createdAt: "asc" },
  });
}

async function getOwnSocialAccountOrThrow(creatorProfileId: string, platform: SocialPlatform) {
  const account = await prisma.creatorSocialAccount.findUnique({
    where: { creatorProfileId_platform: { creatorProfileId, platform } },
  });
  if (!account) {
    throw new HttpError(404, "Add a profile URL for this platform before submitting statistics.");
  }
  return account;
}

export async function submitSocialMetrics(
  creatorProfileId: string,
  platform: SocialPlatform,
  input: SubmitSocialMetricsInput,
  actorUserId: string,
) {
  const account = await getOwnSocialAccountOrThrow(creatorProfileId, platform);

  const submission = await prisma.socialMetricSubmission.create({
    data: {
      socialAccountId: account.id,
      followerCount: input.followerCount,
      followingCount: input.followingCount,
      postCount: input.postCount,
      evidenceUrl: input.evidenceUrl,
      // `source` always defaults to SELF_REPORTED (schema default) — there
      // is no path in this phase that sets API_VERIFIED, because no
      // platform's free API tier gives us real numbers (see
      // docs/SOCIAL_AUTH_AND_ANALYTICS.md).
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "SOCIAL_METRIC_SUBMITTED",
    targetType: "SocialMetricSubmission",
    targetId: submission.id,
    metadata: { platform },
  });

  return submission;
}

/** Only ever the creator's own account's submissions — never another creator's. */
export async function listOwnMetricSubmissions(creatorProfileId: string, platform: SocialPlatform) {
  const account = await getOwnSocialAccountOrThrow(creatorProfileId, platform);
  return prisma.socialMetricSubmission.findMany({
    where: { socialAccountId: account.id },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * The most recent *approved* submission per social account, for the
 * analytics page. Deliberately not "the most recent submission regardless
 * of status" — a rejected or still-pending number must never be presented
 * as the creator's current statistic.
 */
export async function getLatestApprovedMetricsForCreator(creatorProfileId: string) {
  const accounts = await prisma.creatorSocialAccount.findMany({
    where: { creatorProfileId },
    include: {
      metricSubmissions: {
        where: { status: "APPROVED" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  return accounts.map((account) => ({
    platform: account.platform,
    profileUrl: account.profileUrl,
    status: account.status,
    latestApproved: account.metricSubmissions[0] ?? null,
  }));
}

export interface ListSocialMetricsFilters extends ListSocialMetricsQuery {
  platform?: SocialPlatform;
}

/** Admin-only: every creator's submissions, for the review queue. */
export async function listSocialMetricSubmissionsForAdmin(filters: ListSocialMetricsFilters) {
  const where: Prisma.SocialMetricSubmissionWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.platform ? { socialAccount: { platform: filters.platform } } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.socialMetricSubmission.findMany({
      where,
      include: {
        socialAccount: {
          select: {
            platform: true,
            profileUrl: true,
            creatorProfile: { select: { id: true, displayName: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.socialMetricSubmission.count({ where }),
  ]);

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

/**
 * Automatic, API-sourced sync — currently YouTube only, the one platform
 * with a genuinely free, officially-supported statistics endpoint (see
 * youtube.service.ts and docs/PHASE5_CREATOR_DISCOVERY.md). Every other
 * platform throws a clear "not available" error rather than pretending to
 * sync — there is no scraping fallback anywhere in this function.
 *
 * Unlike a self-reported submission, an API-sourced reading is
 * auto-approved: it was never a human's claim to be judged, it's a direct
 * reading from the platform's own official endpoint, so there's nothing
 * for an admin to adjudicate. `source: API_VERIFIED` and the account's
 * `status: METRICS_API_VERIFIED` are the only two places in this entire
 * codebase that ever get set to those values — see
 * docs/SOCIAL_AUTH_AND_ANALYTICS.md for why every other platform stays
 * self-reported-only.
 */
export async function syncSocialMetricsFromApi(creatorProfileId: string, platform: SocialPlatform, actorUserId: string) {
  if (platform !== "YOUTUBE") {
    throw new HttpError(400, "Automatic sync isn't available for this platform yet.");
  }

  const account = await getOwnSocialAccountOrThrow(creatorProfileId, platform);

  if (account.lastSyncedAt && Date.now() - account.lastSyncedAt.getTime() < SYNC_COOLDOWN_MS) {
    const retryAt = new Date(account.lastSyncedAt.getTime() + SYNC_COOLDOWN_MS);
    throw new HttpError(429, `You can sync again after ${retryAt.toISOString()}.`);
  }

  const ref = parseYoutubeChannelRef(account.profileUrl);
  const stats = await fetchYoutubeChannelStats(ref);

  const [updatedAccount, submission] = await prisma.$transaction([
    prisma.creatorSocialAccount.update({
      where: { id: account.id },
      data: { status: "METRICS_API_VERIFIED", platformUserId: stats.channelId, lastSyncedAt: new Date() },
    }),
    prisma.socialMetricSubmission.create({
      data: {
        socialAccountId: account.id,
        followerCount: stats.subscriberCount,
        postCount: stats.videoCount,
        source: "API_VERIFIED",
        status: "APPROVED",
        reviewedAt: new Date(),
      },
    }),
  ]);

  await writeAuditLog({
    actorUserId,
    action: "SOCIAL_METRIC_API_SYNCED",
    targetType: "SocialMetricSubmission",
    targetId: submission.id,
    metadata: { platform, channelId: stats.channelId },
  });

  return { account: updatedAccount, submission };
}

export async function reviewSocialMetricSubmission(
  submissionId: string,
  decision: "APPROVED" | "REJECTED",
  reviewNote: string | undefined,
  reviewerUserId: string,
) {
  const submission = await prisma.socialMetricSubmission.findUnique({
    where: { id: submissionId },
    include: { socialAccount: { select: { platform: true, creatorProfile: { select: { userId: true } } } } },
  });
  if (!submission) throw new HttpError(404, "Submission not found.");
  if (submission.status !== "PENDING") {
    throw new HttpError(409, "This submission has already been reviewed.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Conditional on `status: "PENDING"` as part of the WHERE — a second
    // request racing this one on the same submission affects 0 rows here,
    // not a second successful review.
    const { count } = await tx.socialMetricSubmission.updateMany({
      where: { id: submissionId, status: "PENDING" },
      data: { status: decision, reviewedByUserId: reviewerUserId, reviewNote, reviewedAt: new Date() },
    });
    if (count === 0) {
      throw new HttpError(409, "This submission has already been reviewed.");
    }

    if (decision === "APPROVED") {
      // Reflects "this account now has credible, admin-reviewed
      // self-reported numbers" — still honestly SELF_REPORTED, never
      // promoted to an API-verified status an admin's judgment call can't
      // actually back up.
      await tx.creatorSocialAccount.update({
        where: { id: submission.socialAccountId },
        data: { status: "SELF_REPORTED" },
      });
    }

    return tx.socialMetricSubmission.findUniqueOrThrow({ where: { id: submissionId } });
  });

  await writeAuditLog({
    actorUserId: reviewerUserId,
    action: "SOCIAL_METRIC_REVIEWED",
    targetType: "SocialMetricSubmission",
    targetId: submissionId,
    metadata: { decision },
  });

  // Never includes the admin's `reviewNote` — only the fact of the
  // decision and which platform it was for.
  await createNotification({
    userId: submission.socialAccount.creatorProfile.userId,
    type: decision === "APPROVED" ? "SOCIAL_METRICS_APPROVED" : "SOCIAL_METRICS_REJECTED",
    title: decision === "APPROVED" ? "Your social statistics were approved" : "Your social statistics were not approved",
    body: submission.socialAccount.platform,
    targetType: "SocialMetricSubmission",
    targetId: submissionId,
  });

  return updated;
}
