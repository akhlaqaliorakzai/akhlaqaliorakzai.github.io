import type { Invoice, InvoiceStatus, Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { createNotification } from "../../utils/notifications.js";
import {
  canIssue,
  canVoid,
  computeEffectiveStatus,
  formatMoneyCents,
  generateInvoiceNumber,
  isDraftEditable,
} from "./invoice-lifecycle.js";
import type { CreateInvoiceInput, ListInvoicesQuery, UpdateInvoiceInput } from "./billing.schemas.js";

const INVOICE_DETAIL_INCLUDE = {
  brand: { select: { id: true, companyName: true } },
  campaign: { select: { id: true, title: true, slug: true } },
  lineItems: { orderBy: { sortOrder: "asc" as const } },
  createdBy: { select: { email: true } },
};

function lineItemTotal(quantity: number, unitAmountCents: number): number {
  return quantity * unitAmountCents;
}

/**
 * Attaches the computed, never-stored fields every invoice response needs:
 * `amountPaidCents`/`outstandingCents` (summed from real `IncomingPayment`
 * rows — never from unverified submissions) and `effectiveStatus` (the
 * OVERDUE-aware display status — see invoice-lifecycle.ts). Batches the sum
 * with a single `groupBy` regardless of how many invoices are passed in, so
 * a list view never N+1s this.
 */
async function attachComputedFields<T extends { id: string; totalAmountCents: number; status: InvoiceStatus; dueDate: Date | null }>(
  invoices: T[],
) {
  if (invoices.length === 0) return [] as Array<T & { amountPaidCents: number; outstandingCents: number; effectiveStatus: string }>;
  const sums = await prisma.incomingPayment.groupBy({
    by: ["invoiceId"],
    where: { invoiceId: { in: invoices.map((i) => i.id) } },
    _sum: { amountCents: true },
  });
  const paidByInvoice = new Map(sums.map((s) => [s.invoiceId, s._sum.amountCents ?? 0]));
  return invoices.map((inv) => {
    const amountPaidCents = paidByInvoice.get(inv.id) ?? 0;
    return {
      ...inv,
      amountPaidCents,
      outstandingCents: Math.max(0, inv.totalAmountCents - amountPaidCents),
      effectiveStatus: computeEffectiveStatus(inv.status, inv.dueDate),
    };
  });
}

export async function createInvoice(input: CreateInvoiceInput, actorUserId: string) {
  const brand = await prisma.brandProfile.findUnique({ where: { id: input.brandId } });
  if (!brand) throw new HttpError(400, "Selected brand does not exist.");

  if (input.campaignId) {
    const campaign = await prisma.campaign.findUnique({ where: { id: input.campaignId } });
    if (!campaign || campaign.brandId !== input.brandId) {
      throw new HttpError(400, "Selected campaign does not belong to this brand.");
    }
  }

  if (input.supersedesInvoiceId) {
    const prior = await prisma.invoice.findUnique({ where: { id: input.supersedesInvoiceId } });
    if (!prior || prior.status !== "VOID") {
      throw new HttpError(400, "An invoice can only supersede one that has already been voided.");
    }
  }

  const lineItems = input.lineItems ?? [];
  const totalAmountCents =
    lineItems.length > 0
      ? lineItems.reduce((sum, li) => sum + lineItemTotal(li.quantity, li.unitAmountCents), 0)
      : input.totalAmountCents!;

  const invoiceNumber = await generateInvoiceNumber();

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber,
      brandId: input.brandId,
      campaignId: input.campaignId ?? null,
      currency: input.currency,
      totalAmountCents,
      description: input.description,
      issueDate: input.issueDate ?? null,
      dueDate: input.dueDate ?? null,
      supersedesInvoiceId: input.supersedesInvoiceId ?? null,
      createdByUserId: actorUserId,
      lineItems:
        lineItems.length > 0
          ? {
              create: lineItems.map((li, i) => ({
                description: li.description,
                quantity: li.quantity,
                unitAmountCents: li.unitAmountCents,
                totalAmountCents: lineItemTotal(li.quantity, li.unitAmountCents),
                sortOrder: i,
              })),
            }
          : undefined,
    },
    include: INVOICE_DETAIL_INCLUDE,
  });

  await writeAuditLog({
    actorUserId,
    action: "INVOICE_CREATED",
    targetType: "Invoice",
    targetId: invoice.id,
    metadata: { invoiceNumber, brandId: input.brandId, totalAmountCents, currency: input.currency },
  });

  return invoice;
}

export async function updateInvoice(invoiceId: string, input: UpdateInvoiceInput, actorUserId: string): Promise<Invoice> {
  const existing = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!existing) throw new HttpError(404, "Invoice not found.");
  if (!isDraftEditable(existing.status)) {
    throw new HttpError(409, "Only a draft invoice's financial terms can be edited — void and reissue instead.");
  }

  if (input.campaignId !== undefined && input.campaignId !== null) {
    const campaign = await prisma.campaign.findUnique({ where: { id: input.campaignId } });
    if (!campaign || campaign.brandId !== existing.brandId) {
      throw new HttpError(400, "Selected campaign does not belong to this invoice's brand.");
    }
  }

  const lineItems = input.lineItems;
  const totalAmountCents =
    lineItems && lineItems.length > 0
      ? lineItems.reduce((sum, li) => sum + lineItemTotal(li.quantity, li.unitAmountCents), 0)
      : input.totalAmountCents;

  const invoice = await prisma.$transaction(async (tx) => {
    if (lineItems) {
      await tx.invoiceLineItem.deleteMany({ where: { invoiceId } });
      if (lineItems.length > 0) {
        await tx.invoiceLineItem.createMany({
          data: lineItems.map((li, i) => ({
            invoiceId,
            description: li.description,
            quantity: li.quantity,
            unitAmountCents: li.unitAmountCents,
            totalAmountCents: lineItemTotal(li.quantity, li.unitAmountCents),
            sortOrder: i,
          })),
        });
      }
    }

    return tx.invoice.update({
      where: { id: invoiceId },
      data: {
        campaignId: input.campaignId !== undefined ? input.campaignId : undefined,
        currency: input.currency,
        totalAmountCents: totalAmountCents ?? undefined,
        description: input.description,
        issueDate: input.issueDate !== undefined ? input.issueDate : undefined,
        dueDate: input.dueDate !== undefined ? input.dueDate : undefined,
      },
    });
  });

  await writeAuditLog({ actorUserId, action: "INVOICE_UPDATED", targetType: "Invoice", targetId: invoiceId });

  return invoice;
}

export async function issueInvoice(invoiceId: string, actorUserId: string) {
  const existing = await prisma.invoice.findUnique({ where: { id: invoiceId }, include: { brand: true } });
  if (!existing) throw new HttpError(404, "Invoice not found.");
  if (!canIssue(existing.status)) throw new HttpError(409, "Only a draft invoice can be issued.");
  if (existing.totalAmountCents <= 0) {
    throw new HttpError(400, "Invoice must have a positive amount before it can be issued.");
  }

  const invoice = await prisma.invoice.update({
    where: { id: invoiceId },
    data: { status: "UNPAID", issuedAt: new Date(), issueDate: existing.issueDate ?? new Date() },
  });

  await writeAuditLog({
    actorUserId,
    action: "INVOICE_ISSUED",
    targetType: "Invoice",
    targetId: invoiceId,
    metadata: { invoiceNumber: existing.invoiceNumber },
  });

  await createNotification({
    userId: existing.brand.userId,
    type: "INVOICE_ISSUED",
    title: "New invoice issued",
    body: `${existing.invoiceNumber} — ${formatMoneyCents(existing.totalAmountCents, existing.currency)}`,
    targetType: "Invoice",
    targetId: invoiceId,
  });

  return invoice;
}

export async function voidInvoice(invoiceId: string, reason: string, actorUserId: string) {
  const existing = await prisma.invoice.findUnique({ where: { id: invoiceId }, include: { brand: true } });
  if (!existing) throw new HttpError(404, "Invoice not found.");
  if (!canVoid(existing.status)) throw new HttpError(409, "This invoice is already void.");

  const wasEverIssued = existing.status !== "DRAFT";

  const invoice = await prisma.invoice.update({
    where: { id: invoiceId },
    data: { status: "VOID", voidedAt: new Date(), voidReason: reason },
  });

  await writeAuditLog({
    actorUserId,
    action: "INVOICE_VOIDED",
    targetType: "Invoice",
    targetId: invoiceId,
    metadata: { reason, invoiceNumber: existing.invoiceNumber },
  });

  // A DRAFT invoice was never shown to the brand — nothing to notify them about.
  if (wasEverIssued) {
    await createNotification({
      userId: existing.brand.userId,
      type: "INVOICE_VOIDED",
      title: "An invoice was voided",
      body: `${existing.invoiceNumber} — ${reason}`,
      targetType: "Invoice",
      targetId: invoiceId,
    });
  }

  return invoice;
}

export async function listInvoicesForAdmin(filters: ListInvoicesQuery) {
  const where: Prisma.InvoiceWhereInput = {
    ...(filters.brandId ? { brandId: filters.brandId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.search ? { invoiceNumber: { contains: filters.search, mode: "insensitive" } } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.invoice.findMany({
      where,
      include: { brand: { select: { id: true, companyName: true } }, campaign: { select: { id: true, title: true } } },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    items: await attachComputedFields(items),
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

/** Brand: never sees DRAFT invoices — those haven't been issued to them yet (see createInvoice's own comment on this). */
export async function listInvoicesForBrand(brandId: string, filters: ListInvoicesQuery) {
  const where: Prisma.InvoiceWhereInput = {
    brandId,
    status: filters.status ? filters.status : { not: "DRAFT" },
    ...(filters.search ? { invoiceNumber: { contains: filters.search, mode: "insensitive" } } : {}),
  };
  if (filters.status === "DRAFT") {
    // A brand explicitly filtering for DRAFT should just see nothing, not an error or another brand's drafts.
    return { items: [], page: filters.page, pageSize: filters.pageSize, total: 0, totalPages: 1 };
  }

  const [items, total] = await prisma.$transaction([
    prisma.invoice.findMany({
      where,
      include: { campaign: { select: { id: true, title: true } } },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    items: await attachComputedFields(items),
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

async function getInvoiceDetail(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId }, include: INVOICE_DETAIL_INCLUDE });
  if (!invoice) throw new HttpError(404, "Invoice not found.");
  const [withComputed] = await attachComputedFields([invoice]);
  return withComputed;
}

export async function getInvoiceForAdmin(invoiceId: string) {
  return getInvoiceDetail(invoiceId);
}

/** 404s (not 403) on another brand's invoice — same anti-probing pattern used everywhere else in this codebase. DRAFT invoices 404 for brands too, same reasoning as listInvoicesForBrand. */
export async function getInvoiceForBrandOrThrow(invoiceId: string, brandId: string) {
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.brandId !== brandId || invoice.status === "DRAFT") {
    throw new HttpError(404, "Invoice not found.");
  }
  return getInvoiceDetail(invoiceId);
}

export async function getBrandBillingOverview(brandId: string) {
  const [invoicedByCurrency, receivedByCurrency, overdueCandidates, awaitingVerification] = await Promise.all([
    prisma.invoice.groupBy({
      by: ["currency"],
      where: { brandId, status: { notIn: ["VOID", "DRAFT"] } },
      _sum: { totalAmountCents: true },
    }),
    prisma.incomingPayment.groupBy({
      by: ["currency"],
      where: { invoice: { brandId } },
      _sum: { amountCents: true },
    }),
    prisma.invoice.count({
      where: { brandId, status: { in: ["UNPAID", "PARTIALLY_PAID"] }, dueDate: { lt: new Date() } },
    }),
    prisma.paymentSubmission.count({
      where: { invoice: { brandId }, status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
    }),
  ]);

  return {
    byCurrency: mergeCurrencyTotals(invoicedByCurrency, receivedByCurrency),
    overdueInvoiceCount: overdueCandidates,
    awaitingVerificationCount: awaitingVerification,
  };
}

function mergeCurrencyTotals(
  invoiced: Array<{ currency: string; _sum: { totalAmountCents: number | null } }>,
  received: Array<{ currency: string; _sum: { amountCents: number | null } }>,
) {
  const byCurrency = new Map<string, { invoicedCents: number; receivedCents: number }>();
  for (const row of invoiced) {
    byCurrency.set(row.currency, { invoicedCents: row._sum.totalAmountCents ?? 0, receivedCents: 0 });
  }
  for (const row of received) {
    const existing = byCurrency.get(row.currency) ?? { invoicedCents: 0, receivedCents: 0 };
    byCurrency.set(row.currency, { ...existing, receivedCents: row._sum.amountCents ?? 0 });
  }
  return Array.from(byCurrency.entries()).map(([currency, v]) => ({
    currency,
    ...v,
    outstandingCents: Math.max(0, v.invoicedCents - v.receivedCents),
  }));
}

export { mergeCurrencyTotals };
