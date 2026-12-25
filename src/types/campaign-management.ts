// Mirrors backend/prisma/schema.prisma's Phase 2 models and
// backend/src/modules/campaigns/*. Kept in sync by hand (no shared types
// package across the two standalone projects yet — see
// docs/IMPLEMENTATION_ROADMAP.md), same convention as
// features/auth/types/register-schema.ts.

export type CampaignStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED" | "ARCHIVED";
export type CampaignApplicationStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "WITHDRAWN";
export type ParticipantStatus = "ACTIVE" | "REMOVED" | "COMPLETED";
export type SubmissionStatus =
  | "SUBMITTED"
  | "ADMIN_REVIEW"
  | "BRAND_REVIEW"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "REJECTED";
export type ReviewerRole = "ADMIN" | "BRAND";
export type ReviewDecision = "FORWARDED_TO_BRAND" | "APPROVED" | "REJECTED" | "CHANGES_REQUESTED";

/**
 * Phase 3 — independent of `CampaignStatus` above. NULL means "not part of
 * this workflow" (every campaign Admin creates directly, before or after
 * Phase 3, has `reviewStatus: null` forever). Only set on a campaign a
 * Brand created themselves. See docs/PHASE3_BRAND_CAMPAIGN_REVIEW.md.
 */
export type CampaignReviewStatus = "DRAFT" | "PENDING_REVIEW" | "CHANGES_REQUESTED" | "APPROVED" | "REJECTED";

/**
 * Matches backend's `SocialPlatform` enum exactly (prisma/schema.prisma) —
 * this is a DIFFERENT, smaller set than `types/project.ts`'s `Platform`
 * (which is marketplace-display-only and includes TikTok/Farcaster/Discord
 * that campaigns don't support, and uses different casing for the
 * overlapping values — "YouTube" there vs "YOUTUBE" here). Do not conflate
 * the two; sending the wrong casing/value here is a silent 400 from the
 * backend's Zod validation.
 */
export type CampaignPlatform = "X" | "COINMARKETCAP" | "BINANCE_SQUARE" | "INSTAGRAM" | "YOUTUBE";

export interface Campaign {
  id: string;
  brandId: string;
  createdByUserId: string;
  title: string;
  slug: string;
  /** Nullable since Phase 3 — a Brand can save a bare "title only" draft before filling this in. Always non-null for an ACTIVE campaign. */
  description: string | null;
  /** Nullable since Phase 3 — see `description` above. */
  objective: string | null;
  status: CampaignStatus;
  /** NULL for every Admin-created campaign (before or after Phase 3). Only set on a Brand-created campaign — see `CampaignReviewStatus`. */
  reviewStatus: CampaignReviewStatus | null;
  startDate: string | null;
  endDate: string | null;
  applicationDeadline: string | null;
  requirements: string[];
  eligibilityCriteria: string[];
  targetPlatforms: CampaignPlatform[];
  deliverableSummary: string | null;
  referenceLinks: string[];
  budgetAmount: number | null;
  currency: string;
  participantLimit: number | null;
  submissionInstructions: string | null;
  requiresBrandApproval: boolean;
  createdAt: string;
  updatedAt: string;
  brand?: { id: string; companyName: string };
}

export interface CampaignDeliverable {
  id: string;
  campaignId: string;
  title: string;
  description: string | null;
  platform: CampaignPlatform | null;
  instructions: string | null;
  dueDate: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** Phase 3 — one row per Admin decision on a Brand-submitted campaign. Only ever returned alongside the admin or the owning brand's own campaign detail response, never the creator-facing one. */
export interface CampaignReview {
  id: string;
  campaignId: string;
  reviewerUserId: string;
  decision: ReviewDecision;
  comments: string | null;
  previousStatus: CampaignReviewStatus;
  newStatus: CampaignReviewStatus;
  createdAt: string;
  reviewer?: { email: string };
}

export interface CampaignApplication {
  id: string;
  campaignId: string;
  creatorProfileId: string;
  status: CampaignApplicationStatus;
  message: string | null;
  reviewedByUserId: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  withdrawnAt: string | null;
  createdAt: string;
  updatedAt: string;
  campaign?: { id: string; title: string; slug: string; status?: CampaignStatus };
  // Nullable since Phase 3: a Creator who registered via Google may not
  // have filled this in yet — see types/social.ts and
  // docs/SOCIAL_AUTH_AND_ANALYTICS.md.
  creatorProfile?: { id: string; displayName: string; countryRegion: string | null };
}

export interface CampaignParticipant {
  id: string;
  campaignId: string;
  creatorProfileId: string;
  applicationId: string | null;
  status: ParticipantStatus;
  addedByUserId: string;
  removedAt: string | null;
  removedReason: string | null;
  createdAt: string;
  updatedAt: string;
  campaign?: { id: string; title: string; slug: string; status: CampaignStatus; requiresBrandApproval: boolean };
  // Nullable since Phase 3: a Creator who registered via Google may not
  // have filled this in yet — see types/social.ts and
  // docs/SOCIAL_AUTH_AND_ANALYTICS.md.
  creatorProfile?: { id: string; displayName: string; countryRegion: string | null };
}

export interface SubmissionVersion {
  id: string;
  submissionId: string;
  versionNumber: number;
  postUrl: string;
  platform: CampaignPlatform;
  caption: string | null;
  notes: string | null;
  createdAt: string;
}

export interface SubmissionReview {
  id: string;
  submissionId: string;
  reviewerUserId: string;
  reviewerRole: ReviewerRole;
  decision: ReviewDecision;
  comments: string | null;
  previousStatus: SubmissionStatus;
  newStatus: SubmissionStatus;
  createdAt: string;
}

export interface Submission {
  id: string;
  campaignId: string;
  participantId: string;
  deliverableId: string;
  status: SubmissionStatus;
  createdAt: string;
  updatedAt: string;
  versions: SubmissionVersion[];
  reviews: SubmissionReview[];
  deliverable: { id: string; title: string; platform: CampaignPlatform | null; dueDate: string | null };
  participant: { id: string; creatorProfileId: string; creatorProfile?: { displayName: string } };
  campaign: { id: string; title: string; slug: string; requiresBrandApproval: boolean; brandId: string };
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AdminDashboardStats {
  totalCampaigns: number;
  activeCampaigns: number;
  draftCampaigns: number;
  completedCampaigns: number;
  pendingApplications: number;
  pendingSubmissions: number;
  submissionsAwaitingBrandReview: number;
  activeParticipants: number;
}

export interface CreatorDashboardStats {
  availableCampaigns: number;
  pendingApplications: number;
  acceptedCampaigns: number;
  /** A submission an Admin hasn't looked at yet — distinct from `withBrandForReview`. */
  awaitingAdminReview: number;
  /** Admin already forwarded this to the Brand; waiting on the Brand's decision, not Admin's. */
  withBrandForReview: number;
  approvedSubmissions: number;
  changesRequested: number;
}

export interface BrandDashboardStats {
  totalCampaigns: number;
  activeCampaigns: number;
  completedCampaigns: number;
  participatingCreators: number;
  submissionsAwaitingReview: number;
  approvedSubmissions: number;
  rejectedSubmissions: number;
  totalDeliverables: number;
  /** Phase 3 review-workflow counts — only non-zero for campaigns this brand created itself. */
  draftCampaigns: number;
  changesRequestedCampaigns: number;
  pendingReviewCampaigns: number;
  recentCampaigns: Array<{
    id: string;
    title: string;
    status: CampaignStatus;
    reviewStatus: CampaignReviewStatus | null;
    updatedAt: string;
  }>;
}
