import type { ReviewDecision, SubmissionStatus } from "@prisma/client";

/**
 * Submission review state machine (Phase 2 — see docs/CAMPAIGN_SYSTEM.md).
 *
 * Deliberately collapsed from the brief's suggested 6-status list into a
 * model where SUBMITTED is the one persisted "awaiting admin" resting
 * state; ADMIN_REVIEW is kept in the Prisma enum for forward-compatibility
 * (e.g. a future "admin claimed this for review" step) but nothing in this
 * phase sets it — admin always resolves a SUBMITTED submission in a single
 * decision. This is the kind of state-model simplification the brief
 * explicitly permits ("adapt these statuses if a cleaner state model is
 * needed"); documented as a decision, not silently done.
 *
 *   SUBMITTED         → (admin decides) APPROVED | REJECTED | CHANGES_REQUESTED
 *                       → BRAND_REVIEW, only if campaign.requiresBrandApproval
 *   BRAND_REVIEW      → (brand decides) APPROVED | REJECTED | CHANGES_REQUESTED
 *   CHANGES_REQUESTED → (creator resubmits, new SubmissionVersion) → SUBMITTED
 *                       (always re-enters the ADMIN queue, even if it was the
 *                       brand who last requested changes — matches the
 *                       client's confirmed requirement that admin manages the
 *                       final campaign record every cycle)
 *   APPROVED, REJECTED → terminal in this phase (no creator action, no
 *                       admin/brand "reopen" — not asked for, not added)
 */
const ADMIN_DECISIONS: Record<string, { to: SubmissionStatus; requiresBrandApproval?: boolean }> = {
  APPROVE: { to: "APPROVED" },
  REJECT: { to: "REJECTED" },
  REQUEST_CHANGES: { to: "CHANGES_REQUESTED" },
  FORWARD_TO_BRAND: { to: "BRAND_REVIEW", requiresBrandApproval: true },
};

const BRAND_DECISIONS: Record<string, { to: SubmissionStatus }> = {
  APPROVE: { to: "APPROVED" },
  REJECT: { to: "REJECTED" },
  REQUEST_CHANGES: { to: "CHANGES_REQUESTED" },
};

export type AdminDecisionAction = keyof typeof ADMIN_DECISIONS;
export type BrandDecisionAction = keyof typeof BRAND_DECISIONS;

export const ADMIN_DECISION_ACTIONS = Object.keys(ADMIN_DECISIONS) as AdminDecisionAction[];
export const BRAND_DECISION_ACTIONS = Object.keys(BRAND_DECISIONS) as BrandDecisionAction[];

const DECISION_TO_REVIEW_DECISION: Record<AdminDecisionAction | BrandDecisionAction, ReviewDecision> = {
  APPROVE: "APPROVED",
  REJECT: "REJECTED",
  REQUEST_CHANGES: "CHANGES_REQUESTED",
  FORWARD_TO_BRAND: "FORWARDED_TO_BRAND",
};

export function resolveAdminDecision(
  currentStatus: SubmissionStatus,
  action: AdminDecisionAction,
  campaignRequiresBrandApproval: boolean,
): { nextStatus: SubmissionStatus; reviewDecision: ReviewDecision } | null {
  if (currentStatus !== "SUBMITTED") return null;
  const rule = ADMIN_DECISIONS[action];
  if (!rule) return null;
  if (rule.requiresBrandApproval && !campaignRequiresBrandApproval) return null;
  return { nextStatus: rule.to, reviewDecision: DECISION_TO_REVIEW_DECISION[action] };
}

export function resolveBrandDecision(
  currentStatus: SubmissionStatus,
  action: BrandDecisionAction,
): { nextStatus: SubmissionStatus; reviewDecision: ReviewDecision } | null {
  if (currentStatus !== "BRAND_REVIEW") return null;
  const rule = BRAND_DECISIONS[action];
  if (!rule) return null;
  return { nextStatus: rule.to, reviewDecision: DECISION_TO_REVIEW_DECISION[action] };
}

/** A creator may add a new version (resubmit) only from this status. */
export function canResubmit(currentStatus: SubmissionStatus): boolean {
  return currentStatus === "CHANGES_REQUESTED";
}
