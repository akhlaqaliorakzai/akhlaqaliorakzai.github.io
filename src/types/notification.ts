// Mirrors backend's Phase 6 `Notification` model (backend/prisma/schema.prisma) and
// backend/src/modules/notifications/* — kept in sync by hand, same convention as
// types/campaign-management.ts.

export type NotificationType =
  | "CAMPAIGN_SUBMITTED_FOR_REVIEW"
  | "CAMPAIGN_REVIEWED"
  | "SUBMISSION_CREATED"
  | "SUBMISSION_REVIEWED"
  | "INVOICE_ISSUED"
  | "INVOICE_VOIDED"
  | "PAYMENT_SUBMISSION_CREATED"
  | "PAYMENT_VERIFIED"
  | "PAYMENT_REJECTED"
  | "APPLICATION_ACCEPTED"
  | "APPLICATION_REJECTED"
  | "PAYMENT_RECORD_CREATED"
  | "PAYMENT_STATUS_CHANGED"
  | "SOCIAL_METRICS_APPROVED"
  | "SOCIAL_METRICS_REJECTED"
  | "SUBMISSION_FORWARDED_TO_BRAND";

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string | null;
  targetType: string | null;
  targetId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResult {
  items: Notification[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  unreadCount: number;
}
