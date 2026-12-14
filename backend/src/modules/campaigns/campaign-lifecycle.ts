import type { CampaignStatus } from "@prisma/client";

/**
 * Explicit campaign status transition map (Phase 2 lifecycle rules — see
 * docs/CAMPAIGN_SYSTEM.md for the full write-up). Enforced here, server-side,
 * independent of anything the frontend shows or hides.
 *
 *   DRAFT     → ACTIVE, ARCHIVED
 *   ACTIVE    → PAUSED, COMPLETED, ARCHIVED
 *   PAUSED    → ACTIVE, COMPLETED, ARCHIVED
 *   COMPLETED → ARCHIVED
 *   ARCHIVED  → (terminal — no transitions out)
 */
const ALLOWED_TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  DRAFT: ["ACTIVE", "ARCHIVED"],
  ACTIVE: ["PAUSED", "COMPLETED", "ARCHIVED"],
  PAUSED: ["ACTIVE", "COMPLETED", "ARCHIVED"],
  COMPLETED: ["ARCHIVED"],
  ARCHIVED: [],
};

export function isValidCampaignTransition(from: CampaignStatus, to: CampaignStatus): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from].includes(to);
}
