import { z } from "zod";
import { CampaignInquiryStatus } from "@prisma/client";

/// Mirrors the frontend's BUDGET_RANGES (src/features/campaigns/types/intake-schema.ts)
/// exactly — kept as a fixed list here too, per the approved V1 decision to
/// keep budgetRange optional but still constrained to these choices rather
/// than free text.
export const BUDGET_RANGES = [
  "Under $5,000",
  "$5,000 – $15,000",
  "$15,000 – $50,000",
  "$50,000+",
] as const;

/// Public submission schema. `honeypot` is deliberately not documented as
/// an anti-spam field in anything a client-facing error could echo back —
/// see campaign-inquiries.service.ts#assertNotSpam for why it's checked
/// outside of `.parse()`'s own issue-reporting path.
export const createCampaignInquirySchema = z.object({
  contactName: z.string().trim().min(2, "Enter your name").max(150),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  companyName: z.string().trim().min(2, "Enter your company or project name").max(150),
  // An empty/whitespace string means "not provided," same as omitting the
  // field — normalized to `undefined` before the URL check runs, so a
  // genuinely blank optional field never fails validation.
  website: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().url("Enter a valid website or social link").max(2048).optional(),
  ),
  objective: z.string().trim().min(10, "Describe your campaign objective").max(500),
  budgetRange: z.enum(BUDGET_RANGES).optional(),
  details: z.string().trim().min(20, "Add a bit more detail").max(2000),
  /// Hidden form field a real visitor never fills in. Optional and ignored
  /// by the Zod shape itself (so a validation-issue response never names
  /// it) — checked separately, manually, in the service layer.
  honeypot: z.string().max(200).optional(),
});

export type CreateCampaignInquiryInput = z.infer<typeof createCampaignInquirySchema>;

export const listCampaignInquiriesQuerySchema = z.object({
  status: z.nativeEnum(CampaignInquiryStatus).optional(),
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListCampaignInquiriesQuery = z.infer<typeof listCampaignInquiriesQuerySchema>;

export const updateCampaignInquiryStatusSchema = z.object({
  status: z.nativeEnum(CampaignInquiryStatus),
  adminNotes: z.string().trim().max(2000).optional(),
});

export type UpdateCampaignInquiryStatusInput = z.infer<typeof updateCampaignInquiryStatusSchema>;
