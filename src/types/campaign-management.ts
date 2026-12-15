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
  description: string;
  objective: string;
  status: CampaignStatus;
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
  pendingReviews: number;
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
}
