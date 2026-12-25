import { z } from "zod";
import { isSupportedCurrencyCode } from "../../utils/currency-codes.js";
import { strictIsoDateSchema } from "../../utils/strict-date.js";

// Mirrors Payment's own money convention (payments.schemas.ts): integer
// minor-unit cents, never Decimal/Float, to stay safe against
// floating-point error in every financial calculation in this module.
const currencyCode = z
  .string()
  .trim()
  .length(3)
  .toUpperCase()
  .refine(isSupportedCurrencyCode, { message: "Enter a real ISO 4217 currency code (e.g. USD, EUR, GBP)." });
const amountCents = z.number().int().positive().max(100_000_000, "Amount is unreasonably large");
/** Same field, coerced — every payment-submission field arrives as a string over multipart/form-data, not JSON. */
const coercedAmountCents = z.coerce.number().int().positive().max(100_000_000, "Amount is unreasonably large");
/**
 * A strict, real calendar date (see strict-date.ts for why `z.coerce.date()`
 * isn't safe here — it silently accepts 5-digit years and rolls impossible
 * dates like Feb 30 forward into a different real date instead of
 * rejecting them).
 */
const isoDate = strictIsoDateSchema;

export const invoiceLineItemSchema = z.object({
  description: z.string().trim().min(1).max(500),
  quantity: z.number().int().positive().max(100_000),
  unitAmountCents: amountCents,
});

export const createInvoiceSchema = z
  .object({
    brandId: z.string().uuid(),
    campaignId: z.string().uuid().nullable().optional(),
    currency: currencyCode.default("USD"),
    // Required only when no line items are given — see the refine below.
    totalAmountCents: amountCents.optional(),
    description: z.string().trim().max(5000).optional(),
    issueDate: isoDate.nullable().optional(),
    dueDate: isoDate.nullable().optional(),
    lineItems: z.array(invoiceLineItemSchema).max(50).optional(),
    /** Only valid when the referenced invoice is already VOID — see invoices.service.ts. */
    supersedesInvoiceId: z.string().uuid().optional(),
  })
  .refine((data) => (data.lineItems && data.lineItems.length > 0) || typeof data.totalAmountCents === "number", {
    message: "Provide either a total amount or at least one line item",
    path: ["totalAmountCents"],
  })
  .refine((data) => !data.issueDate || !data.dueDate || data.issueDate <= data.dueDate, {
    message: "Due date must be on or after the issue date",
    path: ["dueDate"],
  });

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;

export const updateInvoiceSchema = z
  .object({
    campaignId: z.string().uuid().nullable().optional(),
    currency: currencyCode.optional(),
    totalAmountCents: amountCents.optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    issueDate: isoDate.nullable().optional(),
    dueDate: isoDate.nullable().optional(),
    lineItems: z.array(invoiceLineItemSchema).max(50).optional(),
  })
  .refine((data) => !data.issueDate || !data.dueDate || data.issueDate <= data.dueDate, {
    message: "Due date must be on or after the issue date",
    path: ["dueDate"],
  });

export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;

export const voidInvoiceSchema = z.object({
  reason: z.string().trim().min(3, "Explain why this invoice is being voided").max(1000),
});

export type VoidInvoiceInput = z.infer<typeof voidInvoiceSchema>;

const invoiceStatusEnum = z.enum(["DRAFT", "UNPAID", "PARTIALLY_PAID", "PAID", "VOID"]);

export const listInvoicesQuerySchema = z.object({
  brandId: z.string().uuid().optional(),
  status: invoiceStatusEnum.optional(),
  /** Searches invoiceNumber only — not description (deliberately not a full-text search over financial descriptions). */
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;

const submissionStatusEnum = z.enum(["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "REJECTED"]);

export const listSubmissionsQuerySchema = z.object({
  brandId: z.string().uuid().optional(),
  invoiceId: z.string().uuid().optional(),
  status: submissionStatusEnum.optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListSubmissionsQuery = z.infer<typeof listSubmissionsQuerySchema>;

/** Brand's own proof-of-payment submission — always multipart/form-data (an evidence file always rides alongside), hence the coerced numeric/date fields. */
export const submitPaymentProofSchema = z.object({
  invoiceId: z.string().uuid(),
  amountCents: coercedAmountCents,
  currency: currencyCode,
  claimedTransactionDate: isoDate,
  paymentMethod: z.string().trim().min(2, "Describe how the transfer was made").max(100),
  transactionReference: z.string().trim().max(200).optional(),
  brandNotes: z.string().trim().max(2000).optional(),
});

export type SubmitPaymentProofInput = z.infer<typeof submitPaymentProofSchema>;

export const rejectSubmissionSchema = z.object({
  adminNotes: z.string().trim().min(3, "Explain what's wrong with this submission").max(2000),
});

export type RejectSubmissionInput = z.infer<typeof rejectSubmissionSchema>;

/** Admin confirms (and may correct) the actual amount/details of a verified transfer — not blindly trusting the brand's claimed figures. Every field optional; omitted ones fall back to what the brand submitted. */
export const verifySubmissionSchema = z.object({
  amountCents: amountCents.optional(),
  currency: currencyCode.optional(),
  receivedAt: isoDate.optional(),
  paymentMethod: z.string().trim().min(2).max(100).optional(),
  transactionReference: z.string().trim().max(200).optional(),
  adminNotes: z.string().trim().max(2000).optional(),
});

export type VerifySubmissionInput = z.infer<typeof verifySubmissionSchema>;

/** Admin recording money received with no prior Brand submission at all — see Invoice/IncomingPayment's own doc comments for why `recordedDirectly` exists. */
export const recordDirectPaymentSchema = z.object({
  invoiceId: z.string().uuid(),
  amountCents,
  currency: currencyCode,
  receivedAt: isoDate,
  paymentMethod: z.string().trim().min(2).max(100),
  transactionReference: z.string().trim().max(200).optional(),
  adminNotes: z.string().trim().max(2000).optional(),
});

export type RecordDirectPaymentInput = z.infer<typeof recordDirectPaymentSchema>;

export const bankInstructionsSchema = z.object({
  currency: currencyCode,
  bankName: z.string().trim().min(2).max(200),
  accountTitle: z.string().trim().min(2).max(200),
  accountNumber: z.string().trim().min(2).max(100),
  iban: z.string().trim().max(50).nullable().optional(),
  swiftBic: z.string().trim().max(20).nullable().optional(),
  bankCountry: z.string().trim().min(2).max(100),
  additionalInstructions: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().default(true),
});

export type BankInstructionsInput = z.infer<typeof bankInstructionsSchema>;
