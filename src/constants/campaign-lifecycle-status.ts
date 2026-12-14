import type { BadgeProps } from "@/components/ui/badge";
import type {
  CampaignApplicationStatus,
  CampaignStatus,
  ParticipantStatus,
  SubmissionStatus,
} from "@/types/campaign-management";

/**
 * Status-meta maps for the real backend-driven campaign system
 * (`types/campaign-management.ts`) — named distinctly from
 * `constants/status.ts`'s `CAMPAIGN_STATUS_META` (public marketplace mock
 * data) since both types happen to be called `CampaignStatus` but represent
 * unrelated concepts. Never import these two from the same place expecting
 * them to be interchangeable.
 */
export const CAMPAIGN_LIFECYCLE_STATUS_META: Record<
  CampaignStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  DRAFT: { label: "Draft", variant: "outline" },
  ACTIVE: { label: "Active", variant: "success" },
  PAUSED: { label: "Paused", variant: "warning" },
  COMPLETED: { label: "Completed", variant: "violet" },
  ARCHIVED: { label: "Archived", variant: "outline" },
};

export const APPLICATION_STATUS_META: Record<
  CampaignApplicationStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  PENDING: { label: "Pending", variant: "warning" },
  ACCEPTED: { label: "Accepted", variant: "success" },
  REJECTED: { label: "Rejected", variant: "destructive" },
  WITHDRAWN: { label: "Withdrawn", variant: "outline" },
};

export const SUBMISSION_STATUS_META: Record<
  SubmissionStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  SUBMITTED: { label: "Awaiting review", variant: "warning" },
  ADMIN_REVIEW: { label: "In admin review", variant: "warning" },
  BRAND_REVIEW: { label: "Awaiting brand review", variant: "violet" },
  CHANGES_REQUESTED: { label: "Changes requested", variant: "destructive" },
  APPROVED: { label: "Approved", variant: "success" },
  REJECTED: { label: "Rejected", variant: "destructive" },
};

export const PARTICIPANT_STATUS_META: Record<
  ParticipantStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  ACTIVE: { label: "Active", variant: "success" },
  REMOVED: { label: "Removed", variant: "outline" },
  COMPLETED: { label: "Completed", variant: "violet" },
};
