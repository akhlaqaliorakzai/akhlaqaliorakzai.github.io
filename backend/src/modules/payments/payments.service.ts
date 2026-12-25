import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { createNotification } from "../../utils/notifications.js";
import { isValidPaymentStatusTransition } from "./payment-lifecycle.js";
import type { CreatePaymentInput, ListPaymentsQuery } from "./payments.schemas.js";

/** Local to this module, deliberately not shared with Brand Billing's own money formatting — the two systems stay independent. */
function formatMoneyForNotification(amountCents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amountCents / 100);
}

/**
 * Admin-managed financial record-keeping. Never created automatically —
 * no code path in the campaign/submission-approval flow writes here (an
 * approved submission is not a payment; see docs/CAMPAIGN_SYSTEM.md §11
 * and docs/OPEN_CLIENT_QUESTIONS.md §23) — and never initiates a real
 * transfer (`txReference` is informational, entered by an admin after a
 * transaction already happened elsewhere; this app never calls a payment
 * API or broadcasts anything on-chain).
 */

export async function createPayment(input: CreatePaymentInput, actorUserId: string) {
  const creator = await prisma.creatorProfile.findUnique({ where: { id: input.creatorProfileId } });
  if (!creator) throw new HttpError(400, "Selected creator does not exist.");

  if (input.walletId) {
    const wallet = await prisma.wallet.findUnique({ where: { id: input.walletId } });
    if (!wallet || wallet.creatorProfileId !== input.creatorProfileId) {
      throw new HttpError(400, "Selected wallet does not belong to this creator.");
    }
  }

  const payment = await prisma.payment.create({
    data: {
      creatorProfileId: input.creatorProfileId,
      walletId: input.walletId,
      amountCents: input.amountCents,
      currency: input.currency,
      description: input.description,
      createdByUserId: actorUserId,
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "PAYMENT_RECORD_CREATED",
    targetType: "Payment",
    targetId: payment.id,
    metadata: { creatorProfileId: input.creatorProfileId, amountCents: input.amountCents, currency: input.currency },
  });

  // Every successful call here is a genuinely new, distinct payment record
  // — unlike a status transition, there's no "already created" race to
  // guard against; each one earns its own notification.
  await createNotification({
    userId: creator.userId,
    type: "PAYMENT_RECORD_CREATED",
    title: "A new payment record was created for you",
    body: `${formatMoneyForNotification(payment.amountCents, payment.currency)} — ${payment.description}`,
    targetType: "Payment",
    targetId: payment.id,
  });

  return payment;
}

export async function updatePaymentStatus(
  paymentId: string,
  newStatus: "PENDING" | "PROCESSING" | "PAID" | "FAILED",
  txReference: string | undefined,
  actorUserId: string,
) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { creatorProfile: { select: { userId: true } } },
  });
  if (!payment) throw new HttpError(404, "Payment not found.");

  if (!isValidPaymentStatusTransition(payment.status, newStatus)) {
    throw new HttpError(409, `Cannot move a payment from ${payment.status} to ${newStatus}.`);
  }

  // Atomic, conditional on the exact status just read — a concurrent
  // second request racing this one on the same payment affects 0 rows
  // here instead of also succeeding, so at most one of them ever reaches
  // the notification below.
  const { count } = await prisma.payment.updateMany({
    where: { id: paymentId, status: payment.status },
    data: {
      status: newStatus,
      txReference: txReference ?? payment.txReference,
      statusUpdatedByUserId: actorUserId,
      statusUpdatedAt: new Date(),
    },
  });
  if (count === 0) {
    throw new HttpError(409, `Cannot move a payment from ${payment.status} to ${newStatus}.`);
  }
  const updated = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });

  await writeAuditLog({
    actorUserId,
    action: "PAYMENT_STATUS_CHANGED",
    targetType: "Payment",
    targetId: paymentId,
    metadata: { from: payment.status, to: newStatus },
  });

  await createNotification({
    userId: payment.creatorProfile.userId,
    type: "PAYMENT_STATUS_CHANGED",
    title: "A payment record's status changed",
    body: `${formatMoneyForNotification(payment.amountCents, payment.currency)} — now ${newStatus}`,
    targetType: "Payment",
    targetId: paymentId,
  });

  return updated;
}

export async function listPaymentsForAdmin(filters: ListPaymentsQuery) {
  const where: Prisma.PaymentWhereInput = {
    ...(filters.creatorProfileId ? { creatorProfileId: filters.creatorProfileId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.payment.findMany({
      where,
      include: { creatorProfile: { select: { id: true, displayName: true } } },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.payment.count({ where }),
  ]);

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

/** Own history only — never another creator's. See creators.routes.ts for the ownership scoping. */
export async function listOwnPayments(creatorProfileId: string) {
  return prisma.payment.findMany({ where: { creatorProfileId }, orderBy: { createdAt: "desc" } });
}

export interface CurrencyEarningsSummary {
  currency: string;
  totalPaidCents: number;
  pendingCount: number;
  processingCount: number;
  failedCount: number;
}

/**
 * A live aggregate over real Payment rows — nothing stored, nothing
 * estimated, matching the same "dashboards are live counts" principle as
 * campaigns/dashboards.service.ts.
 *
 * Grouped strictly by currency — never summed or combined across
 * currencies, and never implicitly converted. A creator with payments in
 * both USD and EUR gets two separate entries here, each independently
 * correct in its own currency; there is no "total" that mixes them.
 */
export async function getOwnEarningsSummary(creatorProfileId: string): Promise<CurrencyEarningsSummary[]> {
  const grouped = await prisma.payment.groupBy({
    by: ["currency", "status"],
    where: { creatorProfileId },
    _sum: { amountCents: true },
    _count: { _all: true },
  });

  const byCurrency = new Map<string, CurrencyEarningsSummary>();
  for (const row of grouped) {
    const entry = byCurrency.get(row.currency) ?? {
      currency: row.currency,
      totalPaidCents: 0,
      pendingCount: 0,
      processingCount: 0,
      failedCount: 0,
    };
    if (row.status === "PAID") entry.totalPaidCents = row._sum.amountCents ?? 0;
    if (row.status === "PENDING") entry.pendingCount = row._count._all;
    if (row.status === "PROCESSING") entry.processingCount = row._count._all;
    if (row.status === "FAILED") entry.failedCount = row._count._all;
    byCurrency.set(row.currency, entry);
  }

  return Array.from(byCurrency.values()).sort((a, b) => a.currency.localeCompare(b.currency));
}
