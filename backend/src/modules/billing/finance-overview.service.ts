import { prisma } from "../../db/prisma.js";
import { mergeCurrencyTotals } from "./invoices.service.js";

/**
 * Every number here is a live aggregate over real rows — nothing stored,
 * nothing estimated, matching this project's established dashboard
 * convention (see campaigns/dashboards.service.ts). Grouped by currency
 * rather than one grand total, since summing different currencies into a
 * single number would be financially meaningless.
 */
export async function getFinanceOverview() {
  const [invoicedByCurrency, receivedByCurrency, overdueInvoiceCount, awaitingVerificationCount, recentInvoices, recentPayments] =
    await Promise.all([
      prisma.invoice.groupBy({
        by: ["currency"],
        where: { status: { notIn: ["VOID", "DRAFT"] } },
        _sum: { totalAmountCents: true },
      }),
      prisma.incomingPayment.groupBy({ by: ["currency"], _sum: { amountCents: true } }),
      prisma.invoice.count({
        where: { status: { in: ["UNPAID", "PARTIALLY_PAID"] }, dueDate: { lt: new Date() } },
      }),
      prisma.paymentSubmission.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
      prisma.invoice.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          invoiceNumber: true,
          status: true,
          totalAmountCents: true,
          currency: true,
          brand: { select: { companyName: true } },
        },
      }),
      prisma.incomingPayment.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          amountCents: true,
          currency: true,
          receivedAt: true,
          recordedDirectly: true,
          invoice: { select: { invoiceNumber: true, brand: { select: { companyName: true } } } },
        },
      }),
    ]);

  return {
    byCurrency: mergeCurrencyTotals(invoicedByCurrency, receivedByCurrency),
    overdueInvoiceCount,
    awaitingVerificationCount,
    recentInvoices,
    recentPayments,
  };
}
