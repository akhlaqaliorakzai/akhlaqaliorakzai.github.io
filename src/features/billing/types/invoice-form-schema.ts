import { z } from "zod";
import { isSupportedCurrencyCode } from "@/constants/iso-currency-codes";
import { isValidIsoCalendarDate } from "@/utils/strict-date";

/** Max amount cents an invoice (or a single line item) can carry — mirrors backend/src/modules/billing/billing.schemas.ts's `amountCents`. */
const MAX_AMOUNT_CENTS = 100_000_000;

/**
 * Parses a user-entered dollar string (from a `type="number" step="0.01"`
 * input) into integer cents, or `null` if it isn't a positive, safe,
 * at-most-2-decimal-place amount within the backend's own cap. Shared by
 * the flat-amount field and every line item's unit price so both paths
 * agree on what "a valid amount" means.
 */
export function parseDollarsToCents(value: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return null;
  const cents = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > MAX_AMOUNT_CENTS) return null;
  return cents;
}

const lineItemFormSchema = z.object({
  key: z.string(),
  description: z.string().trim().min(1, "Enter a description").max(500, "Keep it under 500 characters"),
  quantity: z
    .string()
    .refine((v) => /^\d+$/.test(v) && Number(v) > 0 && Number(v) <= 100_000, {
      message: "Enter a whole number greater than 0",
    }),
  unitPriceDollars: z.string().refine((v) => parseDollarsToCents(v) !== null, {
    message: "Enter a valid amount greater than 0",
  }),
});

export type InvoiceLineItemFormValues = z.infer<typeof lineItemFormSchema>;

export const invoiceFormSchema = z
  .object({
    brandId: z.string().min(1, "Select a brand"),
    campaignId: z.string().optional().default(""),
    currency: z
      .string()
      .trim()
      .length(3, "Enter a 3-letter currency code")
      .refine(isSupportedCurrencyCode, { message: "Enter a real ISO 4217 currency code (e.g. USD, EUR, GBP)" }),
    issueDate: z.string().refine((v) => v === "" || isValidIsoCalendarDate(v), { message: "Enter a valid calendar date" }),
    dueDate: z.string().refine((v) => v === "" || isValidIsoCalendarDate(v), { message: "Enter a valid calendar date" }),
    description: z.string().max(5000, "Keep the description under 5000 characters"),
    flatAmountDollars: z.string(),
    lineItems: z.array(lineItemFormSchema).max(50, "At most 50 line items"),
  })
  .superRefine((data, ctx) => {
    if (data.issueDate !== "" && data.dueDate !== "" && data.issueDate > data.dueDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Due date must be on or after the issue date",
        path: ["dueDate"],
      });
    }

    if (data.lineItems.length === 0) {
      if (parseDollarsToCents(data.flatAmountDollars) === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a total amount, or add at least one line item",
          path: ["flatAmountDollars"],
        });
      }
    }
  });

export type InvoiceFormValues = z.infer<typeof invoiceFormSchema>;

export const BLANK_INVOICE_FORM_VALUES: InvoiceFormValues = {
  brandId: "",
  campaignId: "",
  currency: "USD",
  issueDate: "",
  dueDate: "",
  description: "",
  flatAmountDollars: "",
  lineItems: [],
};
