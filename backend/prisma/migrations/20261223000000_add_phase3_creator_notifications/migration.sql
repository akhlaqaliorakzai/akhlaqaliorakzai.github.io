-- This migration was hand-authored to match this project's existing
-- convention for additive enum-value migrations (see the comments in
-- 20261217000000_add_social_api_sync_audit_action,
-- 20261220000000_add_password_changed_audit_action, and
-- 20261222020000_add_brand_billing_payments for precedent).
--
-- Creator Portal V1, Phase 3: seven new NotificationType values for the
-- four approved notification categories — application accepted/rejected,
-- payment record created/payment status changed, social statistics
-- approved/rejected, and submission forwarded to brand (creator-facing
-- side only; the existing brand-facing SUBMISSION_REVIEWED notification at
-- that same step is unchanged). Purely additive — no existing enum value,
-- column, row, or constraint is touched or removed.

ALTER TYPE "NotificationType" ADD VALUE 'APPLICATION_ACCEPTED';
ALTER TYPE "NotificationType" ADD VALUE 'APPLICATION_REJECTED';
ALTER TYPE "NotificationType" ADD VALUE 'PAYMENT_RECORD_CREATED';
ALTER TYPE "NotificationType" ADD VALUE 'PAYMENT_STATUS_CHANGED';
ALTER TYPE "NotificationType" ADD VALUE 'SOCIAL_METRICS_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'SOCIAL_METRICS_REJECTED';
ALTER TYPE "NotificationType" ADD VALUE 'SUBMISSION_FORWARDED_TO_BRAND';
