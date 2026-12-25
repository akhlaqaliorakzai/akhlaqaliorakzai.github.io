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

export interface BrandReferralMade {
  id: string;
  companyName: string;
  createdAt: string;
}

export interface OwnReferralInfo {
  referralCode: string;
  referredBy: { status: ReferralStatus; createdAt: string; referrer: ReferralCounterparty } | null;
  referralsMade: ReferralMade[];
  /**
   * Brands this creator is credited with referring — set only by an Admin
   * at brand-invitation time, never by the creator. No status (unlike
   * `referralsMade`'s CreatorReferral rows): a brand credit, once the
   * brand accepts, is a plain fact with no revoke/active distinction
   * modeled today. No commission/amount field exists anywhere on this —
   * see the backend's own comment in referrals.service.ts.
   */
  brandReferrals: BrandReferralMade[];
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

export interface CurrencyEarningsSummary {
  currency: string;
  totalPaidCents: number;
  pendingCount: number;
  processingCount: number;
  failedCount: number;
}

/**
 * Grouped strictly by currency, never combined — a creator with payments
 * in more than one currency gets one entry per currency, each with its
 * own independently correct paid total and status counts. There is no
 * flat/global total anywhere in this type; mirrors
 * backend/src/modules/payments/payments.service.ts's `getOwnEarningsSummary`.
 */
export type EarningsSummary = CurrencyEarningsSummary[];
