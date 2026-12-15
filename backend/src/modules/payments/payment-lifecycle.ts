import type { PaymentStatus } from "@prisma/client";

/**
 * A generic, admin-managed bookkeeping lifecycle — deliberately not tied to
 * any specific commission/payout calculation (none exists yet; see
 * docs/OPEN_CLIENT_QUESTIONS.md §19-20, §23). Mirrors the same
 * "explicit transition map, server-enforced" pattern as
 * campaigns/campaign-lifecycle.ts and campaigns/submission-lifecycle.ts.
 *
 *   PENDING    -> PROCESSING, FAILED
 *   PROCESSING -> PAID, FAILED
 *   PAID, FAILED -> terminal (no reopening a finished payment in this phase)
 */
const ALLOWED_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  PENDING: ["PROCESSING", "FAILED"],
  PROCESSING: ["PAID", "FAILED"],
  PAID: [],
  FAILED: [],
};

export function isValidPaymentStatusTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from].includes(to);
}
