import { z } from "zod";

/** Mirrors the Prisma `SocialPlatform` enum — the single shared source for every platform-value list in this file. */
const socialPlatformEnum = z.enum(["X", "COINMARKETCAP", "BINANCE_SQUARE", "INSTAGRAM", "YOUTUBE"]);

export const socialPlatformParamSchema = z.object({
  platform: socialPlatformEnum,
});

export const upsertSocialAccountSchema = z.object({
  profileUrl: z.string().trim().url("Enter a valid profile URL"),
});

export type UpsertSocialAccountInput = z.infer<typeof upsertSocialAccountSchema>;

export const submitSocialMetricsSchema = z
  .object({
    followerCount: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
    followingCount: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
    postCount: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
    evidenceUrl: z.string().trim().url("Enter a valid URL").optional(),
  })
  .refine(
    (data) => data.followerCount !== undefined || data.followingCount !== undefined || data.postCount !== undefined,
    { message: "Enter at least one statistic." },
  );

export type SubmitSocialMetricsInput = z.infer<typeof submitSocialMetricsSchema>;

export const reviewSocialMetricsSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().trim().max(2000).optional(),
});

export type ReviewSocialMetricsInput = z.infer<typeof reviewSocialMetricsSchema>;

export const listSocialMetricsQuerySchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  // Previously accepted by the service's own filter (ListSocialMetricsFilters
  // in social.service.ts) but dropped here before ever reaching it, since an
  // unrecognized query key is silently stripped by a non-strict Zod `.parse`
  // — fixed by actually declaring it.
  platform: socialPlatformEnum.optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListSocialMetricsQuery = z.infer<typeof listSocialMetricsQuerySchema>;
