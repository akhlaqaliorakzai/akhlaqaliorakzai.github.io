import type { BadgeProps } from "@/components/ui/badge";
import type {
  CampaignApplicationStatus,
  CampaignReviewStatus,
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

/**
 * Phase 3 — see CampaignReviewStatus's own comment in types/campaign-management.ts.
 * DRAFT's label is deliberately NOT "Draft" — it's always shown right next to
 * `CampaignStatusBadge`, which already renders "Draft" for `CampaignStatus.DRAFT`
 * (every brand-created campaign is in both DRAFT states at once before its
 * first submission). Reusing the same word produced a confusing "Draft Draft"
 * next to the title (found during browser QA) — "Not submitted" disambiguates
 * the two independent axes without duplicating text.
 */
export const CAMPAIGN_REVIEW_STATUS_META: Record<
  CampaignReviewStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  DRAFT: { label: "Not submitted", variant: "outline" },
  PENDING_REVIEW: { label: "Pending admin review", variant: "warning" },
  CHANGES_REQUESTED: { label: "Changes requested", variant: "destructive" },
  APPROVED: { label: "Approved", variant: "success" },
  REJECTED: { label: "Rejected", variant: "destructive" },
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

/**
 * A creator's own standing in one campaign — a different axis from the
 * campaign's own `CampaignStatus` (`CAMPAIGN_LIFECYCLE_STATUS_META` above),
 * which is rendered right alongside this one everywhere a participant row
 * appears (My Campaigns, the admin creator-detail page's campaign list).
 * `ACTIVE` and `COMPLETED` deliberately do NOT reuse `CAMPAIGN_LIFECYCLE_STATUS_META`'s
 * own "Active"/"Completed" wording — same "two badges, same word" problem
 * already solved once for `CampaignReviewStatus.DRAFT` above ("Draft Draft"),
 * found again here during browser QA: an ACTIVE participant in an ACTIVE
 * campaign showed two identical green "Active" badges with no way to tell
 * them apart. "Removed" never collides (no `CampaignStatus` is called that),
 * so it's left as-is.
 */
export const PARTICIPANT_STATUS_META: Record<
  ParticipantStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  ACTIVE: { label: "Participating", variant: "success" },
  REMOVED: { label: "Removed", variant: "outline" },
  COMPLETED: { label: "Participation complete", variant: "violet" },
};
