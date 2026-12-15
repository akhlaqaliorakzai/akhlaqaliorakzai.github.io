import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type { PaginatedResult } from "@/types/campaign-management";
import type { AdminPayment, AdminReferral, AdminWallet, PaymentStatus, ReferralStatus } from "@/types/finance";

export interface ListReferralsParams {
  status?: ReferralStatus;
  page?: number;
  pageSize?: number;
}

export interface ListWalletsParams {
  creatorProfileId?: string;
  page?: number;
  pageSize?: number;
}

export interface ListPaymentsParams {
  creatorProfileId?: string;
  status?: PaymentStatus;
  page?: number;
  pageSize?: number;
}

export interface CreatePaymentInput {
  creatorProfileId: string;
  walletId?: string;
  amountCents: number;
  currency?: string;
  description: string;
}

/** Thin wrapper over /api/admin/{referrals,wallets,payments}. */
export const adminFinanceService = {
  async listReferrals(params: ListReferralsParams = {}): Promise<PaginatedResult<AdminReferral>> {
    return apiClient.get(`/api/admin/referrals${toQueryString(params)}`);
  },

  async revokeReferral(referralId: string, reason?: string): Promise<{ referral: AdminReferral }> {
    return apiClient.post(`/api/admin/referrals/${referralId}/revoke`, { reason });
  },

  async listWallets(params: ListWalletsParams = {}): Promise<PaginatedResult<AdminWallet>> {
    return apiClient.get(`/api/admin/wallets${toQueryString(params)}`);
  },

  async listPayments(params: ListPaymentsParams = {}): Promise<PaginatedResult<AdminPayment>> {
    return apiClient.get(`/api/admin/payments${toQueryString(params)}`);
  },

  async createPayment(input: CreatePaymentInput): Promise<{ payment: AdminPayment }> {
    return apiClient.post("/api/admin/payments", input);
  },

  async updatePaymentStatus(
    paymentId: string,
    status: PaymentStatus,
    txReference?: string,
  ): Promise<{ payment: AdminPayment }> {
    return apiClient.post(`/api/admin/payments/${paymentId}/status`, { status, txReference });
  },
};
