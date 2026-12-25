import { z } from "zod";

// Sibling to campaign-form-schema.ts's `campaignFormSchema`, deliberately
// NOT derived from it — that schema backs the Admin create/edit form and
// stays untouched by this phase. The difference here is real, not
// cosmetic: a Brand must be able to save a bare "title only" draft (every
// field but `title` is optional), and there is no `brandId` or
// `requiresBrandApproval` field at all (session-derived / Admin-only).
const campaignPlatformEnum = z.enum(["X", "COINMARKETCAP", "BINANCE_SQUARE", "INSTAGRAM", "YOUTUBE"]);

export const brandCampaignFormSchema = z
  .object({
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(150),
    description: z.string().trim().max(5000).optional(),
    objective: z.string().trim().max(1000).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    applicationDeadline: z.string().optional(),
    requirements: z.string().max(5000).optional(),
    eligibilityCriteria: z.string().max(5000).optional(),
    targetPlatforms: z.array(campaignPlatformEnum).max(5).default([]),
    deliverableSummary: z.string().trim().max(2000).optional(),
    referenceLinks: z.string().max(2000).optional(),
    budgetAmount: z.string().optional(),
    currency: z.string().trim().length(3).toUpperCase().default("USD"),
    participantLimit: z.string().optional(),
    submissionInstructions: z.string().trim().max(3000).optional(),
  })
  .refine((data) => !data.startDate || !data.endDate || data.startDate <= data.endDate, {
    message: "Start date must be before end date",
    path: ["endDate"],
  });

export type BrandCampaignFormValues = z.infer<typeof brandCampaignFormSchema>;
