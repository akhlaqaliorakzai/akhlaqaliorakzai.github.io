// Mirrors backend/src/modules/campaign-inquiries/campaign-inquiries.schemas.ts and
// the Prisma CampaignInquiry model (Task 37). Deliberately NOT re-exported
// from types/index.ts's barrel — same convention as admin-creator.ts /
// finance.ts / billing.ts — import directly from "@/types/campaign-inquiry".
//
// This is a standalone record — note there is no BrandProfile, Campaign, or
// submitter-User relation anywhere on this type. That separation is
// deliberate and approved: an inquiry never automatically creates a Brand
// account or a Campaign.

export type CampaignInquiryStatus = "NEW" | "REVIEWING" | "CONTACTED" | "ACCEPTED" | "DECLINED" | "CLOSED";

/// Mirrors backend/src/modules/campaign-inquiries/campaign-inquiries.schemas.ts's
/// BUDGET_RANGES exactly, which itself mirrors the public intake form's
/// BUDGET_RANGES (src/features/campaigns/types/intake-schema.ts).
export const BUDGET_RANGES = ["Under $5,000", "$5,000 – $15,000", "$15,000 – $50,000", "$50,000+"] as const;

interface CampaignInquiryBase {
  id: string;
  contactName: string;
  email: string;
  companyName: string;
  website: string | null;
  objective: string;
  budgetRange: string | null;
  details: string;
  status: CampaignInquiryStatus;
  adminNotes: string | null;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/// List-row shape — returned only by GET /api/admin/campaign-inquiries.
/// `isPossibleDuplicate` is computed fresh by the backend on every list
/// call (see campaign-inquiries.service.ts#listCampaignInquiriesForAdmin);
/// it is never stored, never a block, and never a merge — see Task 36/38's
/// approved decision.
export interface AdminCampaignInquiryListItem extends CampaignInquiryBase {
  isPossibleDuplicate: boolean;
}

/// Detail shape — returned only by GET /api/admin/campaign-inquiries/:id.
/// `reviewedBy` is the one field the list response never includes.
export interface AdminCampaignInquiryDetail extends CampaignInquiryBase {
  reviewedBy: { id: string; email: string } | null;
}
