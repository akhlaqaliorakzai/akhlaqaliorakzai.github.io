// Mirrors backend/prisma/schema.prisma's Phase 3 social-account/metrics
// models and backend/src/modules/social/*. Kept in sync by hand, same
// convention as types/campaign-management.ts — and deliberately NOT
// re-exported from types/index.ts's barrel for the same reason that file
// isn't either: import directly from "@/types/social".
//
// `platform` reuses CampaignPlatform from types/campaign-management.ts
// rather than defining a third near-duplicate — both map onto the exact
// same backend `SocialPlatform` Prisma enum.
import type { CampaignPlatform } from "./campaign-management";

export type SocialAccountStatus =
  | "PROFILE_SUBMITTED"
  | "SELF_REPORTED"
  | "OAUTH_CONNECTED"
  | "OWNERSHIP_VERIFIED"
  | "METRICS_API_VERIFIED";

export type SocialMetricSource = "SELF_REPORTED" | "API_VERIFIED";
export type MetricReviewStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface SocialMetricSubmission {
  id: string;
  socialAccountId: string;
  followerCount: number | null;
  followingCount: number | null;
  postCount: number | null;
  evidenceUrl: string | null;
  source: SocialMetricSource;
  status: MetricReviewStatus;
  reviewedByUserId: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface CreatorSocialAccount {
  id: string;
  creatorProfileId: string;
  platform: CampaignPlatform;
  profileUrl: string;
  isRequired: boolean;
  status: SocialAccountStatus;
  platformUserId: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
  metricSubmissions?: SocialMetricSubmission[];
}

export interface AdminSocialMetricSubmission extends SocialMetricSubmission {
  socialAccount: {
    platform: CampaignPlatform;
    profileUrl: string;
    creatorProfile: { id: string; displayName: string };
  };
}

export interface LatestMetricsEntry {
  platform: CampaignPlatform;
  profileUrl: string;
  status: SocialAccountStatus;
  latestApproved: SocialMetricSubmission | null;
}

export interface CreatorProfileDetail {
  id: string;
  userId: string;
  displayName: string;
  countryRegion: string | null;
  bio: string;
  createdAt: string;
  updatedAt: string;
  socialAccounts: CreatorSocialAccount[];
}
