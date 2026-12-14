import { z } from "zod";

// Mirrors backend/src/modules/campaigns/campaigns.schemas.ts's
// createCampaignSchema/updateCampaignSchema (kept in sync by hand, same
// convention as features/auth/types/*).
const campaignPlatformEnum = z.enum(["X", "COINMARKETCAP", "BINANCE_SQUARE", "INSTAGRAM", "YOUTUBE"]);

export const campaignFormSchema = z
  .object({
    brandId: z.string().min(1, "Select a brand"),
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(150),
    description: z.string().trim().min(10, "Description must be at least 10 characters").max(5000),
    objective: z.string().trim().min(5, "Objective must be at least 5 characters").max(1000),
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
    requiresBrandApproval: z.boolean().default(false),
  })
  .refine((data) => !data.startDate || !data.endDate || data.startDate <= data.endDate, {
    message: "Start date must be before end date",
    path: ["endDate"],
  });

export type CampaignFormValues = z.infer<typeof campaignFormSchema>;

/** Splits a textarea's newline-separated lines into a trimmed, non-empty string array — used for requirements/eligibility/reference links. */
export function linesToArray(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function arrayToLines(value: string[] | undefined): string {
  return (value ?? []).join("\n");
}
