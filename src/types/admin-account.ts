// Mirrors backend/src/modules/admin/invitations.service.ts and
// audit-log.service.ts response shapes (Phase 6). Deliberately NOT
// re-exported from types/index.ts's barrel, same convention as
// admin-creator.ts / campaign-management.ts / social.ts / finance.ts —
// import directly from "@/types/admin-account".

export type InvitationStatus = "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";

export interface AdminBrandInvitation {
  id: string;
  email: string;
  companyName: string;
  contactName: string;
  status: InvitationStatus;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  referredByCreatorId: string | null;
  referredByCreator: { id: string; displayName: string } | null;
  // Computed server-side on read, never persisted — a still-PENDING
  // invitation whose expiresAt has passed. See
  // backend/src/modules/admin/invitations.service.ts#listBrandInvitations.
  expired: boolean;
}

export type AuditAction =
  | "USER_REGISTERED"
  | "USER_LOGIN_SUCCESS"
  | "USER_LOGIN_FAILED"
  | "USER_LOGOUT"
  | "BRAND_INVITATION_CREATED"
  | "BRAND_INVITATION_ACCEPTED"
  | "BRAND_INVITATION_REVOKED"
  | "ADMIN_BOOTSTRAPPED"
  | "CAMPAIGN_CREATED"
  | "CAMPAIGN_UPDATED"
  | "CAMPAIGN_STATUS_CHANGED"
  | "CAMPAIGN_APPLICATION_SUBMITTED"
  | "CAMPAIGN_APPLICATION_WITHDRAWN"
  | "CAMPAIGN_APPLICATION_DECIDED"
  | "CAMPAIGN_PARTICIPANT_ASSIGNED"
  | "CAMPAIGN_PARTICIPANT_REMOVED"
  | "CAMPAIGN_DELIVERABLE_CREATED"
  | "CAMPAIGN_DELIVERABLE_UPDATED"
  | "SUBMISSION_CREATED"
  | "SUBMISSION_RESUBMITTED"
  | "SUBMISSION_REVIEWED"
  | "EXTERNAL_ACCOUNT_LINKED"
  | "SOCIAL_METRIC_SUBMITTED"
  | "SOCIAL_METRIC_REVIEWED"
  | "CREATOR_REFERRAL_RECORDED"
  | "CREATOR_REFERRAL_REVOKED"
  | "WALLET_ADDED"
  | "WALLET_UPDATED"
  | "WALLET_REMOVED"
  | "PAYMENT_RECORD_CREATED"
  | "PAYMENT_STATUS_CHANGED"
  | "SOCIAL_METRIC_API_SYNCED"
  | "USER_DEACTIVATED"
  | "USER_REACTIVATED";

export interface AuditLogEntry {
  id: string;
  actorUserId: string | null;
  actor: { id: string; email: string; role: "CREATOR" | "BRAND" | "ADMIN" } | null;
  action: AuditAction;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}
