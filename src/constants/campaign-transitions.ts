import type { CampaignStatus } from "@/types/campaign-management";

/**
 * Mirrors backend/src/modules/campaigns/campaign-lifecycle.ts's transition
 * map — used only to decide which action buttons to show. The backend
 * independently re-validates every transition; this is a UI convenience,
 * not the enforcement point (see docs/SECURITY_AND_PRIVACY.md).
 */
export const ALLOWED_CAMPAIGN_TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  DRAFT: ["ACTIVE", "ARCHIVED"],
  ACTIVE: ["PAUSED", "COMPLETED", "ARCHIVED"],
  PAUSED: ["ACTIVE", "COMPLETED", "ARCHIVED"],
  COMPLETED: ["ARCHIVED"],
  ARCHIVED: [],
};

export const STATUS_TRANSITION_LABEL: Record<CampaignStatus, string> = {
  DRAFT: "Move to draft",
  ACTIVE: "Activate",
  PAUSED: "Pause",
  COMPLETED: "Mark completed",
  ARCHIVED: "Archive",
};
