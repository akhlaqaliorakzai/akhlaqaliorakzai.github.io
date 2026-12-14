import { z } from "zod";

// Mirrors backend/src/modules/social/social.schemas.ts's submitSocialMetricsSchema.
export const metricsSubmissionSchema = z
  .object({
    followerCount: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
    followingCount: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
    postCount: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
    evidenceUrl: z.union([z.literal(""), z.string().trim().url("Enter a valid URL")]).optional(),
  })
  .refine(
    (data) => data.followerCount !== undefined || data.followingCount !== undefined || data.postCount !== undefined,
    { message: "Enter at least one statistic.", path: ["followerCount"] },
  );

export type MetricsSubmissionFormValues = z.infer<typeof metricsSubmissionSchema>;
