import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type { PaginatedResult } from "@/types/campaign-management";
import type {
  BankInstructions,
  FinanceOverview,
  Invoice,
  InvoiceStatus,
  PaymentSubmission,
  PaymentSubmissionStatus,
} from "@/types/billing";

export interface InvoiceLineItemInput {
  description: string;
  quantity: number;
  unitAmountCents: number;
}

export interface CreateInvoicePayload {
  brandId: string;
  campaignId?: string | null;
  currency?: string;
  totalAmountCents?: number;
  description?: string;
  issueDate?: string | null;
  dueDate?: string | null;
  lineItems?: InvoiceLineItemInput[];
  supersedesInvoiceId?: string;
}

export type UpdateInvoicePayload = Partial<Omit<CreateInvoicePayload, "brandId" | "supersedesInvoiceId">>;

export interface BankInstructionsPayload {
  currency: string;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  iban?: string | null;
  swiftBic?: string | null;
  bankCountry: string;
  additionalInstructions?: string | null;
  isActive?: boolean;
}

export const adminBillingService = {
  overview: () => apiClient.get<{ stats: FinanceOverview }>("/api/admin/billing/overview"),

  list: (params: { brandId?: string; status?: InvoiceStatus; search?: string; page?: number; pageSize?: number } = {}) =>
    apiClient.get<PaginatedResult<Invoice>>(`/api/admin/billing${toQueryString(params)}`),

  get: (id: string) => apiClient.get<{ invoice: Invoice }>(`/api/admin/billing/${id}`),

  create: (payload: CreateInvoicePayload) => apiClient.post<{ invoice: Invoice }>("/api/admin/billing", payload),

  update: (id: string, payload: UpdateInvoicePayload) => apiClient.patch<{ invoice: Invoice }>(`/api/admin/billing/${id}`, payload),

  issue: (id: string) => apiClient.post<{ invoice: Invoice }>(`/api/admin/billing/${id}/issue`, {}),

  void: (id: string, reason: string) => apiClient.post<{ invoice: Invoice }>(`/api/admin/billing/${id}/void`, { reason }),

  listSubmissions: (
    params: { brandId?: string; invoiceId?: string; status?: PaymentSubmissionStatus; page?: number; pageSize?: number } = {},
  ) => apiClient.get<PaginatedResult<PaymentSubmission>>(`/api/admin/billing/submissions${toQueryString(params)}`),

  markUnderReview: (submissionId: string) =>
    apiClient.post<{ submission: PaymentSubmission }>(`/api/admin/billing/submissions/${submissionId}/under-review`, {}),

  reject: (submissionId: string, adminNotes: string) =>
    apiClient.post<{ submission: PaymentSubmission }>(`/api/admin/billing/submissions/${submissionId}/reject`, { adminNotes }),

  verify: (
    submissionId: string,
    overrides: {
      amountCents?: number;
      currency?: string;
      receivedAt?: string;
      paymentMethod?: string;
      transactionReference?: string;
      adminNotes?: string;
    } = {},
  ) => apiClient.post(`/api/admin/billing/submissions/${submissionId}/verify`, overrides),

  evidenceUrl: (submissionId: string) => `/api/admin/billing/submissions/${submissionId}/evidence`,
  fetchEvidence: (submissionId: string) => apiClient.getBlob(`/api/admin/billing/submissions/${submissionId}/evidence`),

  recordDirectPayment: (payload: {
    invoiceId: string;
    amountCents: number;
    currency: string;
    receivedAt: string;
    paymentMethod: string;
    transactionReference?: string;
    adminNotes?: string;
  }) => apiClient.post("/api/admin/billing/payments/direct", payload),

  listBankInstructions: () => apiClient.get<{ instructions: BankInstructions[] }>("/api/admin/billing/bank-instructions"),

  saveBankInstructions: (payload: BankInstructionsPayload) =>
    apiClient.post<{ instructions: BankInstructions }>("/api/admin/billing/bank-instructions", payload),
};
