import type { CampaignReviewStatus, ReviewDecision } from "@prisma/client";

/**
 * Brand-submitted campaign review state machine (Phase 3 — see
 * docs/PHASE3_BRAND_CAMPAIGN_REVIEW.md). Mirrors the shape of
 * submission-lifecycle.ts deliberately, for the same reason that file gives:
 * one small, explicit, server-enforced transition table beats scattering
 * `if` checks across routes/services.
 *
 *   DRAFT              → (brand submits)            PENDING_REVIEW
 *   PENDING_REVIEW      → (brand withdraws)           DRAFT
 *                        → (admin decides)            APPROVED | REJECTED | CHANGES_REQUESTED
 *   CHANGES_REQUESTED   → (brand edits, resubmits)    PENDING_REVIEW
 *   APPROVED, REJECTED  → terminal in this phase. Admin approving the review
 *                        does NOT activate the campaign — Admin separately,
 *                        and only Admin, calls the existing, unchanged
 *                        `CampaignStatus` transition endpoint
 *                        (changeCampaignStatus) to actually go live. No
 *                        "reopen an approved/rejected review" flow was asked
 *                        for or added here, matching the same terminal-state
 *                        decision already made for submissions.
 */
const ADMIN_CAMPAIGN_DECISIONS: Record<string, CampaignReviewStatus> = {
  APPROVE: "APPROVED",
  REJECT: "REJECTED",
  REQUEST_CHANGES: "CHANGES_REQUESTED",
};

export type AdminCampaignDecisionAction = keyof typeof ADMIN_CAMPAIGN_DECISIONS;
export const ADMIN_CAMPAIGN_DECISION_ACTIONS = Object.keys(
  ADMIN_CAMPAIGN_DECISIONS,
) as AdminCampaignDecisionAction[];

const DECISION_TO_REVIEW_DECISION: Record<AdminCampaignDecisionAction, ReviewDecision> = {
  APPROVE: "APPROVED",
  REJECT: "REJECTED",
  REQUEST_CHANGES: "CHANGES_REQUESTED",
};

export function resolveAdminCampaignDecision(
  currentReviewStatus: CampaignReviewStatus | null,
  action: AdminCampaignDecisionAction,
): { nextStatus: CampaignReviewStatus; reviewDecision: ReviewDecision } | null {
  if (currentReviewStatus !== "PENDING_REVIEW") return null;
  const nextStatus = ADMIN_CAMPAIGN_DECISIONS[action];
  if (!nextStatus) return null;
  return { nextStatus, reviewDecision: DECISION_TO_REVIEW_DECISION[action] };
}

/** A Brand may edit title/description/deliverables/etc. only in these states — not while PENDING_REVIEW (must withdraw first) and not once APPROVED/REJECTED (terminal). */
export function canBrandEditCampaign(reviewStatus: CampaignReviewStatus | null): boolean {
  return reviewStatus === "DRAFT" || reviewStatus === "CHANGES_REQUESTED";
}

export function canSubmitForReview(reviewStatus: CampaignReviewStatus | null): boolean {
  return reviewStatus === "DRAFT" || reviewStatus === "CHANGES_REQUESTED";
}

export function canWithdrawReview(reviewStatus: CampaignReviewStatus | null): boolean {
  return reviewStatus === "PENDING_REVIEW";
}
