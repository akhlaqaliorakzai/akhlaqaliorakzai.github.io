import { z } from "zod";

export const redeemReferralCodeSchema = z.object({
  code: z.string().trim().toUpperCase().min(4).max(16),
});

export type RedeemReferralCodeInput = z.infer<typeof redeemReferralCodeSchema>;

export const revokeReferralSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});

export type RevokeReferralInput = z.infer<typeof revokeReferralSchema>;

export const listReferralsQuerySchema = z.object({
  status: z.enum(["ACTIVE", "REVOKED"]).optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListReferralsQuery = z.infer<typeof listReferralsQuerySchema>;
