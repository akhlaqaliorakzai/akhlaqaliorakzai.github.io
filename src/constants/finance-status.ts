import type { BadgeProps } from "@/components/ui/badge";
import type { PaymentStatus, ReferralStatus, WalletVerificationStatus } from "@/types/finance";

/** Mirrors backend/prisma/schema.prisma's Phase 4 enums — see types/finance.ts. */
export const REFERRAL_STATUS_META: Record<ReferralStatus, { label: string; variant: NonNullable<BadgeProps["variant"]> }> = {
  ACTIVE: { label: "Active", variant: "success" },
  REVOKED: { label: "Revoked", variant: "destructive" },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; variant: NonNullable<BadgeProps["variant"]> }> = {
  PENDING: { label: "Pending", variant: "warning" },
  PROCESSING: { label: "Processing", variant: "violet" },
  PAID: { label: "Paid", variant: "success" },
  FAILED: { label: "Failed", variant: "destructive" },
};

export const WALLET_VERIFICATION_STATUS_META: Record<
  WalletVerificationStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  UNVERIFIED: { label: "Unverified", variant: "outline" },
  VERIFIED: { label: "Verified", variant: "success" },
};
