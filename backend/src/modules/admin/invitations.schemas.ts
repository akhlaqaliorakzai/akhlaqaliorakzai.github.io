import { z } from "zod";
import { passwordSchema } from "../auth/auth.schemas.js";

export const createBrandInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  companyName: z.string().trim().min(2).max(150),
  contactName: z.string().trim().min(2).max(150),
  /// Admin-entered only — the brand never sees or sets this. See
  /// docs/OPEN_CLIENT_QUESTIONS.md §20 for why no revenue/commission is
  /// calculated from it.
  referredByCreatorId: z.string().uuid().optional(),
});

export type CreateBrandInvitationInput = z.infer<typeof createBrandInvitationSchema>;

export const acceptBrandInvitationSchema = z.object({
  password: passwordSchema,
});

export type AcceptBrandInvitationInput = z.infer<typeof acceptBrandInvitationSchema>;
