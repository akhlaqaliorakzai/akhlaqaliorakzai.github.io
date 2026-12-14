import type { BadgeProps } from "@/components/ui/badge";
import type { MetricReviewStatus, SocialAccountStatus } from "@/types/social";

/** Mirrors backend/prisma/schema.prisma's SocialAccountStatus — see types/social.ts. */
export const SOCIAL_ACCOUNT_STATUS_META: Record<
  SocialAccountStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  PROFILE_SUBMITTED: { label: "Profile link submitted", variant: "outline" },
  SELF_REPORTED: { label: "Self-reported stats on file", variant: "violet" },
  OAUTH_CONNECTED: { label: "Connected", variant: "success" },
  OWNERSHIP_VERIFIED: { label: "Ownership verified", variant: "success" },
  METRICS_API_VERIFIED: { label: "API-verified", variant: "success" },
};

export const METRIC_REVIEW_STATUS_META: Record<
  MetricReviewStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  PENDING: { label: "Pending review", variant: "warning" },
  APPROVED: { label: "Admin-reviewed", variant: "success" },
  REJECTED: { label: "Rejected", variant: "destructive" },
};
