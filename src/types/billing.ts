// Mirrors backend/prisma/schema.prisma's Phase 8 billing models and
// backend/src/modules/billing/*. Kept in sync by hand, same convention as
// types/campaign-management.ts and types/finance.ts — deliberately NOT
// re-exported from types/index.ts's barrel for the same reason those
// aren't either: import directly from "@/types/billing".
//
// Deliberately separate from types/finance.ts's `Payment` (outgoing
// Creator payouts) — these are two different, unrelated money flows. See
// docs/PHASE8_BRAND_BILLING.md.

export type InvoiceStatus = "DRAFT" | "UNPAID" | "PARTIALLY_PAID" | "PAID" | "VOID";
/** Never a real stored value — only ever appears as `effectiveStatus` on an API response. See invoice-lifecycle.ts's own comment on why. */
export type EffectiveInvoiceStatus = InvoiceStatus | "OVERDUE";
export type PaymentSubmissionStatus = "SUBMITTED" | "UNDER_REVIEW" | "VERIFIED" | "REJECTED";

export interface InvoiceLineItem {
  id: string;
  invoiceId: string;
  description: string;
  quantity: number;
  unitAmountCents: number;
  totalAmountCents: number;
  sortOrder: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  brandId: string;
  campaignId: string | null;
  currency: string;
  totalAmountCents: number;
  description: string | null;
  status: InvoiceStatus;
  issueDate: string | null;
  dueDate: string | null;
  issuedAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  supersedesInvoiceId: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  // Computed, never stored — see invoices.service.ts's attachComputedFields.
  amountPaidCents: number;
  outstandingCents: number;
  effectiveStatus: EffectiveInvoiceStatus;
  brand?: { id: string; companyName: string };
  campaign?: { id: string; title: string; slug?: string } | null;
  createdBy?: { email: string };
  lineItems?: InvoiceLineItem[];
}

export interface EvidenceFileMeta {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface PaymentSubmission {
  id: string;
  invoiceId: string;
  submittedByUserId: string;
  amountCents: number;
  currency: string;
  claimedTransactionDate: string;
  paymentMethod: string;
  transactionReference: string | null;
  brandNotes: string | null;
  status: PaymentSubmissionStatus;
  adminNotes: string | null;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  submittedAt: string;
  evidenceFile: EvidenceFileMeta;
  invoice?: { id: string; invoiceNumber: string; currency: string; brandId: string; brand: { companyName: string } };
  submittedBy?: { email: string };
  reviewedBy?: { email: string } | null;
}

export interface IncomingPayment {
  id: string;
  invoiceId: string;
  submissionId: string | null;
  amountCents: number;
  currency: string;
  receivedAt: string;
  paymentMethod: string;
  transactionReference: string | null;
  recordedDirectly: boolean;
  verifiedByUserId: string;
  createdAt: string;
}

export interface BankInstructions {
  id: string;
  currency: string;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  iban: string | null;
  swiftBic: string | null;
  bankCountry: string;
  additionalInstructions: string | null;
  isActive: boolean;
  updatedByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CurrencyTotals {
  currency: string;
  invoicedCents: number;
  receivedCents: number;
  outstandingCents: number;
}

export interface FinanceOverview {
  byCurrency: CurrencyTotals[];
  overdueInvoiceCount: number;
  awaitingVerificationCount: number;
  recentInvoices: Array<{
    id: string;
    invoiceNumber: string;
    status: InvoiceStatus;
    totalAmountCents: number;
    currency: string;
    brand: { companyName: string };
  }>;
  recentPayments: Array<{
    id: string;
    amountCents: number;
    currency: string;
    receivedAt: string;
    recordedDirectly: boolean;
    invoice: { invoiceNumber: string; brand: { companyName: string } };
  }>;
}

export interface BrandBillingOverview {
  byCurrency: CurrencyTotals[];
  overdueInvoiceCount: number;
  awaitingVerificationCount: number;
}
