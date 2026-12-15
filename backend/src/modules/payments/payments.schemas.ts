import { z } from "zod";

// A payment always starts PENDING (schema default) — there is no field
// here that lets the creating admin set an initial status, so a payment
// can never be born already "PAID" without going through the transition
// endpoint (and its audit trail) below.
export const createPaymentSchema = z.object({
  creatorProfileId: z.string().uuid(),
  walletId: z.string().uuid().optional(),
  amountCents: z.number().int().positive().max(100_000_000, "Amount is unreasonably large"),
  currency: z.string().trim().length(3).toUpperCase().default("USD"),
  // Free text, not a structured commission reference — see
  // schema.prisma's Payment model comment and
  // docs/OPEN_CLIENT_QUESTIONS.md §23 for why.
  description: z.string().trim().min(3, "Describe what this payment is for").max(2000),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

export const updatePaymentStatusSchema = z.object({
  status: z.enum(["PENDING", "PROCESSING", "PAID", "FAILED"]),
  txReference: z.string().trim().max(200).optional(),
});

export type UpdatePaymentStatusInput = z.infer<typeof updatePaymentStatusSchema>;

export const listPaymentsQuerySchema = z.object({
  creatorProfileId: z.string().uuid().optional(),
  status: z.enum(["PENDING", "PROCESSING", "PAID", "FAILED"]).optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
