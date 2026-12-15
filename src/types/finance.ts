// Mirrors backend/prisma/schema.prisma's Phase 4 referral/wallet/payment
// models and backend/src/modules/{referrals,wallets,payments}/*. Kept in
// sync by hand, same convention as types/campaign-management.ts and
// types/social.ts — deliberately NOT re-exported from types/index.ts's
// barrel for the same reason those two aren't either: import directly
// from "@/types/finance".
//
// None of these types carry a commission/revenue amount anywhere — see
// docs/OPEN_CLIENT_QUESTIONS.md §19-20,23 for why none is calculated yet.

export type ReferralStatus = "ACTIVE" | "REVOKED";
export type WalletVerificationStatus = "UNVERIFIED" | "VERIFIED";
export type PaymentStatus = "PENDING" | "PROCESSING" | "PAID" | "FAILED";

export interface ReferralCounterparty {
  id: string;
  displayName: string;
}

export interface ReferralMade {
  id: string;
  status: ReferralStatus;
  createdAt: string;
  referred: ReferralCounterparty;
}

export interface OwnReferralInfo {
  referralCode: string;
  referredBy: { status: ReferralStatus; createdAt: string; referrer: ReferralCounterparty } | null;
  referralsMade: ReferralMade[];
}

export interface AdminReferral {
  id: string;
  status: ReferralStatus;
  revokedReason: string | null;
  revokedAt: string | null;
  createdAt: string;
  referrer: ReferralCounterparty;
  referred: ReferralCounterparty;
}

export interface Wallet {
  id: string;
  creatorProfileId: string;
  address: string;
  network: string;
  label: string | null;
  isPrimary: boolean;
  verificationStatus: WalletVerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminWallet extends Wallet {
  creatorProfile: ReferralCounterparty;
}

export interface Payment {
  id: string;
  creatorProfileId: string;
  walletId: string | null;
  amountCents: number;
  currency: string;
  description: string;
  status: PaymentStatus;
  txReference: string | null;
  createdByUserId: string;
  statusUpdatedByUserId: string | null;
  statusUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPayment extends Payment {
  creatorProfile: ReferralCounterparty;
}

export interface EarningsSummary {
  totalPaidCents: number;
  pendingCount: number;
  processingCount: number;
  failedCount: number;
}
