import { apiClient } from "./api-client";
import type { EarningsSummary, OwnReferralInfo, Payment, Wallet } from "@/types/finance";

export interface CreateWalletInput {
  address: string;
  network: string;
  label?: string;
  isPrimary?: boolean;
}

export interface UpdateWalletInput {
  label?: string;
  isPrimary?: boolean;
}

/** Thin wrapper over the "/me/referrals*", "/me/wallets*", "/me/payments", "/me/earnings" routes in creators.routes.ts. */
export const creatorFinanceService = {
  async getReferralInfo(): Promise<OwnReferralInfo> {
    return apiClient.get<OwnReferralInfo>("/api/creators/me/referrals");
  },

  async redeemReferralCode(code: string): Promise<{ referral: unknown }> {
    return apiClient.post("/api/creators/me/referrals/redeem", { code });
  },

  async listWallets(): Promise<Wallet[]> {
    const { wallets } = await apiClient.get<{ wallets: Wallet[] }>("/api/creators/me/wallets");
    return wallets;
  },

  async createWallet(input: CreateWalletInput): Promise<Wallet> {
    const { wallet } = await apiClient.post<{ wallet: Wallet }>("/api/creators/me/wallets", input);
    return wallet;
  },

  async updateWallet(walletId: string, input: UpdateWalletInput): Promise<Wallet> {
    const { wallet } = await apiClient.patch<{ wallet: Wallet }>(`/api/creators/me/wallets/${walletId}`, input);
    return wallet;
  },

  async deleteWallet(walletId: string): Promise<void> {
    await apiClient.delete(`/api/creators/me/wallets/${walletId}`);
  },

  async listPayments(): Promise<Payment[]> {
    const { payments } = await apiClient.get<{ payments: Payment[] }>("/api/creators/me/payments");
    return payments;
  },

  async getEarningsSummary(): Promise<EarningsSummary> {
    const { summary } = await apiClient.get<{ summary: EarningsSummary }>("/api/creators/me/earnings");
    return summary;
  },
};
