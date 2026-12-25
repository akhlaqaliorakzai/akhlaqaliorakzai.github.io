import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type { PaginatedResult } from "@/types/campaign-management";
import type { BankInstructions, BrandBillingOverview, Invoice, InvoiceStatus, PaymentSubmission } from "@/types/billing";

export interface SubmitPaymentProofPayload {
  amountCents: number;
  currency: string;
  claimedTransactionDate: string;
  paymentMethod: string;
  transactionReference?: string;
  brandNotes?: string;
  evidenceFile: File;
}

export const brandBillingService = {
  overview: () => apiClient.get<{ stats: BrandBillingOverview }>("/api/brands/billing/overview"),

  list: (params: { status?: InvoiceStatus; search?: string; page?: number; pageSize?: number } = {}) =>
    apiClient.get<PaginatedResult<Invoice>>(`/api/brands/billing${toQueryString(params)}`),

  get: (id: string) => apiClient.get<{ invoice: Invoice; submissions: PaymentSubmission[] }>(`/api/brands/billing/${id}`),

  bankInstructionsFor: (currency: string) =>
    apiClient.get<{ instructions: BankInstructions | null }>(`/api/brands/billing/bank-instructions/${currency}`),

  submitProof: (invoiceId: string, payload: SubmitPaymentProofPayload) => {
    const formData = new FormData();
    formData.set("amountCents", String(payload.amountCents));
    formData.set("currency", payload.currency);
    formData.set("claimedTransactionDate", payload.claimedTransactionDate);
    formData.set("paymentMethod", payload.paymentMethod);
    if (payload.transactionReference) formData.set("transactionReference", payload.transactionReference);
    if (payload.brandNotes) formData.set("brandNotes", payload.brandNotes);
    formData.set("evidence", payload.evidenceFile);
    return apiClient.postForm<{ submission: PaymentSubmission }>(`/api/brands/billing/${invoiceId}/submissions`, formData);
  },

  fetchEvidence: (invoiceId: string, submissionId: string) =>
    apiClient.getBlob(`/api/brands/billing/${invoiceId}/submissions/${submissionId}/evidence`),
};
