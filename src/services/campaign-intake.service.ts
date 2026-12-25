import { apiClient } from "./api-client";

/// Mirrors backend/src/modules/campaign-inquiries/campaign-inquiries.schemas.ts's
/// createCampaignInquirySchema. Brand-only — see docs note on
/// StartCampaignPage for why the parallel creator-intake path was removed.
export interface CampaignInquiryPayload {
  contactName: string;
  email: string;
  companyName: string;
  website?: string;
  objective: string;
  budgetRange?: string;
  details: string;
  /// See brand-intake-form.tsx — always empty for a real visitor.
  honeypot?: string;
}

/// Deliberately minimal — matches the real POST /api/campaign-inquiries
/// 201 response exactly (backend/src/modules/campaign-inquiries/campaign-inquiries.routes.ts).
/// The backend never echoes back submitted content, and this type must
/// never grow fields the endpoint doesn't actually return.
export interface CampaignInquiryResult {
  id: string;
  createdAt: string;
}

export const campaignIntakeService = {
  /// A real, persistent submission — not a demo. The server is the only
  /// source of truth for whether this succeeded; this function never
  /// fabricates a result of its own.
  submit: (payload: CampaignInquiryPayload) =>
    apiClient.post<{ inquiry: CampaignInquiryResult }>("/api/campaign-inquiries", payload),
};
