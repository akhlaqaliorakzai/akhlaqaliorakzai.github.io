import { z } from "zod";

export const socialPlatformParamSchema = z.object({
  platform: z.enum(["X", "COINMARKETCAP", "BINANCE_SQUARE", "INSTAGRAM", "YOUTUBE"]),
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
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListSocialMetricsQuery = z.infer<typeof listSocialMetricsQuerySchema>;
