import { z } from "zod";

export const listAuditLogQuerySchema = z.object({
  action: z
    .enum([
      "USER_REGISTERED",
      "USER_LOGIN_SUCCESS",
      "USER_LOGIN_FAILED",
      "USER_LOGOUT",
      "BRAND_INVITATION_CREATED",
      "BRAND_INVITATION_ACCEPTED",
      "BRAND_INVITATION_REVOKED",
      "ADMIN_BOOTSTRAPPED",
      "CAMPAIGN_CREATED",
      "CAMPAIGN_UPDATED",
      "CAMPAIGN_STATUS_CHANGED",
      "CAMPAIGN_APPLICATION_SUBMITTED",
      "CAMPAIGN_APPLICATION_WITHDRAWN",
      "CAMPAIGN_APPLICATION_DECIDED",
      "CAMPAIGN_PARTICIPANT_ASSIGNED",
      "CAMPAIGN_PARTICIPANT_REMOVED",
      "CAMPAIGN_DELIVERABLE_CREATED",
      "CAMPAIGN_DELIVERABLE_UPDATED",
      "SUBMISSION_CREATED",
      "SUBMISSION_RESUBMITTED",
      "SUBMISSION_REVIEWED",
      "EXTERNAL_ACCOUNT_LINKED",
      "SOCIAL_METRIC_SUBMITTED",
      "SOCIAL_METRIC_REVIEWED",
      "CREATOR_REFERRAL_RECORDED",
      "CREATOR_REFERRAL_REVOKED",
      "WALLET_ADDED",
      "WALLET_UPDATED",
      "WALLET_REMOVED",
      "PAYMENT_RECORD_CREATED",
      "PAYMENT_STATUS_CHANGED",
      "SOCIAL_METRIC_API_SYNCED",
      "USER_DEACTIVATED",
      "USER_REACTIVATED",
    ])
    .optional(),
  targetType: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
});

export type ListAuditLogQuery = z.infer<typeof listAuditLogQuerySchema>;
