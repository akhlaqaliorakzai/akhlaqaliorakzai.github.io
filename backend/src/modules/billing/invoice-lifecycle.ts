import type { InvoiceStatus } from "@prisma/client";
import { prisma } from "../../db/prisma.js";

/**
 * Invoice lifecycle (see docs/PHASE8_BRAND_BILLING.md):
 *
 *   DRAFT            → (admin issues)              UNPAID
 *   UNPAID            → (verified payment, partial)  PARTIALLY_PAID
 *                      → (verified payment, in full)  PAID
 *   PARTIALLY_PAID    → (more verified payment)       PARTIALLY_PAID | PAID
 *   any non-VOID       → (admin voids, with a reason)  VOID
 *
 * PARTIALLY_PAID/PAID are never set directly by an admin action — they're
 * always *recomputed* from the real sum of verified `IncomingPayment` rows
 * every time one is created (see payment-submissions.service.ts), so the
 * stored `status` can never drift from the actual verified-payment total.
 *
 * OVERDUE is deliberately never one of the persisted enum values — it's
 * computed here, at read time, from `dueDate` vs now, exactly mirroring
 * this schema's existing `BrandInvitation` "expired-on-read" pattern (see
 * invitations.service.ts). No background job anywhere keeps this accurate;
 * none is needed.
 */

export function isDraftEditable(status: InvoiceStatus): boolean {
  return status === "DRAFT";
}

export function canIssue(status: InvoiceStatus): boolean {
  return status === "DRAFT";
}

export function canVoid(status: InvoiceStatus): boolean {
  return status !== "VOID";
}

/** Only an issued, not-yet-fully-paid invoice can receive new submissions or verified payments. */
export function canAcceptPayment(status: InvoiceStatus): boolean {
  return status === "UNPAID" || status === "PARTIALLY_PAID";
}

export function computeStatusFromPaid(totalAmountCents: number, paidCents: number): "UNPAID" | "PARTIALLY_PAID" | "PAID" {
  if (paidCents <= 0) return "UNPAID";
  if (paidCents >= totalAmountCents) return "PAID";
  return "PARTIALLY_PAID";
}

export type EffectiveInvoiceStatus = InvoiceStatus | "OVERDUE";

export function computeEffectiveStatus(status: InvoiceStatus, dueDate: Date | null): EffectiveInvoiceStatus {
  if ((status === "UNPAID" || status === "PARTIALLY_PAID") && dueDate && dueDate.getTime() < Date.now()) {
    return "OVERDUE";
  }
  return status;
}

export function formatMoneyCents(cents: number, currency: string): string {
  return `${(cents / 100).toFixed(2)} ${currency}`;
}

/**
 * Sequential, human-readable: "INV-{year}-{0001}". A simple count-based
 * sequence with a bounded collision-retry loop — the same convention
 * campaigns.service.ts's `generateUniqueSlug` already uses for the same
 * reason (admin-only, low-frequency writes; not trying to be a
 * concurrency-proof global counter).
 */
export async function generateInvoiceNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const existingCount = await prisma.invoice.count({ where: { invoiceNumber: { startsWith: prefix } } });
  let suffix = existingCount + 1;
  let candidate = `${prefix}${String(suffix).padStart(4, "0")}`;
  while (await prisma.invoice.findUnique({ where: { invoiceNumber: candidate }, select: { id: true } })) {
    suffix += 1;
    candidate = `${prefix}${String(suffix).padStart(4, "0")}`;
  }
  return candidate;
}
