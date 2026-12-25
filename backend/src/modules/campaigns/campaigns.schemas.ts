import { z } from "zod";

const socialPlatformEnum = z.enum(["X", "COINMARKETCAP", "BINANCE_SQUARE", "INSTAGRAM", "YOUTUBE"]);
const campaignStatusEnum = z.enum(["DRAFT", "ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"]);

const isoDate = z.coerce.date();

export const createCampaignSchema = z
  .object({
    brandId: z.string().uuid("Select a brand"),
    title: z.string().trim().min(3).max(150),
    description: z.string().trim().min(10).max(5000),
    objective: z.string().trim().min(5).max(1000),
    startDate: isoDate.nullable().optional(),
    endDate: isoDate.nullable().optional(),
    applicationDeadline: isoDate.nullable().optional(),
    requirements: z.array(z.string().trim().min(1)).max(30).default([]),
    eligibilityCriteria: z.array(z.string().trim().min(1)).max(30).default([]),
    targetPlatforms: z.array(socialPlatformEnum).max(5).default([]),
    deliverableSummary: z.string().trim().max(2000).nullable().optional(),
    referenceLinks: z.array(z.string().trim().url()).max(10).default([]),
    budgetAmount: z.number().int().positive().nullable().optional(),
    currency: z.string().trim().length(3).toUpperCase().default("USD"),
    participantLimit: z.number().int().positive().nullable().optional(),
    submissionInstructions: z.string().trim().max(3000).nullable().optional(),
    requiresBrandApproval: z.boolean().default(false),
    /** Defaults to DRAFT if omitted — campaigns are not published by accident. */
    status: z.enum(["DRAFT", "ACTIVE"]).default("DRAFT"),
  })
  .refine(
    (data) => !data.startDate || !data.endDate || data.startDate <= data.endDate,
    { message: "Start date must be before end date", path: ["endDate"] },
  )
  .refine(
    (data) => !data.applicationDeadline || !data.endDate || data.applicationDeadline <= data.endDate,
    { message: "Application deadline must be on or before the campaign end date", path: ["applicationDeadline"] },
  );

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;

export const updateCampaignSchema = z
  .object({
    title: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().min(10).max(5000).optional(),
    objective: z.string().trim().min(5).max(1000).optional(),
    startDate: isoDate.nullable().optional(),
    endDate: isoDate.nullable().optional(),
    applicationDeadline: isoDate.nullable().optional(),
    requirements: z.array(z.string().trim().min(1)).max(30).optional(),
    eligibilityCriteria: z.array(z.string().trim().min(1)).max(30).optional(),
    targetPlatforms: z.array(socialPlatformEnum).max(5).optional(),
    deliverableSummary: z.string().trim().max(2000).nullable().optional(),
    referenceLinks: z.array(z.string().trim().url()).max(10).optional(),
    budgetAmount: z.number().int().positive().nullable().optional(),
    currency: z.string().trim().length(3).toUpperCase().optional(),
    participantLimit: z.number().int().positive().nullable().optional(),
    submissionInstructions: z.string().trim().max(3000).nullable().optional(),
    requiresBrandApproval: z.boolean().optional(),
    // Deliberately no `brandId`, `id`, `slug`, `createdByUserId`, or `status`
    // here — ownership can't be reassigned through an edit, and status
    // changes go through the dedicated transition endpoint so every change
    // passes through campaign-lifecycle.ts's validation.
  })
  .refine(
    (data) => !data.startDate || !data.endDate || data.startDate <= data.endDate,
    { message: "Start date must be before end date", path: ["endDate"] },
  );

export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>;

export const changeCampaignStatusSchema = z.object({
  status: campaignStatusEnum,
});

const campaignReviewStatusEnum = z.enum(["DRAFT", "PENDING_REVIEW", "CHANGES_REQUESTED", "APPROVED", "REJECTED"]);

export const listCampaignsQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: campaignStatusEnum.optional(),
  /** Admin-only in practice (the brand router scopes to its own brandId regardless); lets the admin review queue filter to e.g. PENDING_REVIEW. */
  reviewStatus: campaignReviewStatusEnum.optional(),
  brandId: z.string().uuid().optional(),
  platform: socialPlatformEnum.optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListCampaignsQuery = z.infer<typeof listCampaignsQuerySchema>;

export const createDeliverableSchema = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(2000).nullable().optional(),
  platform: socialPlatformEnum.nullable().optional(),
  instructions: z.string().trim().max(2000).nullable().optional(),
  dueDate: isoDate.nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});

export const updateDeliverableSchema = createDeliverableSchema.partial();

export const createApplicationSchema = z.object({
  message: z.string().trim().max(2000).optional(),
});

export const decideApplicationSchema = z.object({
  decision: z.enum(["ACCEPTED", "REJECTED"]),
  reviewNote: z.string().trim().max(2000).optional(),
});

export const listApplicationsQuerySchema = z.object({
  campaignId: z.string().uuid().optional(),
  status: z.enum(["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN"]).optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export const listSubmissionsQuerySchema = z.object({
  campaignId: z.string().uuid().optional(),
  status: z
    .enum(["SUBMITTED", "ADMIN_REVIEW", "BRAND_REVIEW", "CHANGES_REQUESTED", "APPROVED", "REJECTED"])
    .optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export const assignParticipantSchema = z.object({
  creatorProfileId: z.string().uuid(),
});

export const removeParticipantSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});

export const createSubmissionSchema = z.object({
  deliverableId: z.string().uuid(),
  postUrl: z.string().trim().url("Enter a valid post URL"),
  platform: socialPlatformEnum,
  caption: z.string().trim().max(2000).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export const adminReviewSubmissionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "REQUEST_CHANGES", "FORWARD_TO_BRAND"]),
  comments: z.string().trim().max(2000).optional(),
});

export const brandReviewSubmissionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "REQUEST_CHANGES"]),
  comments: z.string().trim().max(2000).optional(),
});

// --- Phase 3: Brand campaign creation + Admin review ------------------------
// See docs/PHASE3_BRAND_CAMPAIGN_REVIEW.md. Deliberately separate schemas
// from the admin ones above (not `.omit()`/`.extend()` derivatives) so the
// admin schemas above — already tested, already in production use — are
// never touched by this phase. A Brand-created campaign has no `brandId`
// (always the caller's own, session-derived), no `status` (always starts
// DRAFT), and no `requiresBrandApproval` (Admin-only, per the brief).
//
// Everything besides `title` is optional here — a Brand must be able to
// save a bare, incomplete draft (`submitCampaignForReviewSchema`'s sibling
// service function, not this schema, is where real minimums are enforced,
// at submit time).

export const createBrandCampaignSchema = z
  .object({
    title: z.string().trim().min(3).max(150),
    // Nullable, not just optional — the real BrandCampaignForm always sends
    // this key as `null` (not omitted) when the field is empty, matching
    // updateBrandCampaignSchema below. Caught by browser testing: the form
    // always includes the key, so `.optional()` alone (accepts only
    // `undefined`) rejected every title-only draft with a 400.
    description: z.string().trim().max(5000).nullable().optional(),
    objective: z.string().trim().max(1000).nullable().optional(),
    startDate: isoDate.nullable().optional(),
    endDate: isoDate.nullable().optional(),
    applicationDeadline: isoDate.nullable().optional(),
    requirements: z.array(z.string().trim().min(1)).max(30).default([]),
    eligibilityCriteria: z.array(z.string().trim().min(1)).max(30).default([]),
    targetPlatforms: z.array(socialPlatformEnum).max(5).default([]),
    deliverableSummary: z.string().trim().max(2000).nullable().optional(),
    referenceLinks: z.array(z.string().trim().url()).max(10).default([]),
    budgetAmount: z.number().int().positive().nullable().optional(),
    currency: z.string().trim().length(3).toUpperCase().default("USD"),
    participantLimit: z.number().int().positive().nullable().optional(),
    submissionInstructions: z.string().trim().max(3000).nullable().optional(),
  })
  .refine(
    (data) => !data.startDate || !data.endDate || data.startDate <= data.endDate,
    { message: "Start date must be before end date", path: ["endDate"] },
  )
  .refine(
    (data) => !data.applicationDeadline || !data.endDate || data.applicationDeadline <= data.endDate,
    { message: "Application deadline must be on or before the campaign end date", path: ["applicationDeadline"] },
  );

export type CreateBrandCampaignInput = z.infer<typeof createBrandCampaignSchema>;

export const updateBrandCampaignSchema = z
  .object({
    title: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    objective: z.string().trim().max(1000).nullable().optional(),
    startDate: isoDate.nullable().optional(),
    endDate: isoDate.nullable().optional(),
    applicationDeadline: isoDate.nullable().optional(),
    requirements: z.array(z.string().trim().min(1)).max(30).optional(),
    eligibilityCriteria: z.array(z.string().trim().min(1)).max(30).optional(),
    targetPlatforms: z.array(socialPlatformEnum).max(5).optional(),
    deliverableSummary: z.string().trim().max(2000).nullable().optional(),
    referenceLinks: z.array(z.string().trim().url()).max(10).optional(),
    budgetAmount: z.number().int().positive().nullable().optional(),
    currency: z.string().trim().length(3).toUpperCase().optional(),
    participantLimit: z.number().int().positive().nullable().optional(),
    submissionInstructions: z.string().trim().max(3000).nullable().optional(),
    // No `requiresBrandApproval` — stays Admin-only, per the brief.
  })
  .refine(
    (data) => !data.startDate || !data.endDate || data.startDate <= data.endDate,
    { message: "Start date must be before end date", path: ["endDate"] },
  );

export type UpdateBrandCampaignInput = z.infer<typeof updateBrandCampaignSchema>;

export const adminReviewCampaignSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "REQUEST_CHANGES"]),
  comments: z.string().trim().max(2000).optional(),
});
