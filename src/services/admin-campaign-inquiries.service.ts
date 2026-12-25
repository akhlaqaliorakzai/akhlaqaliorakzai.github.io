import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type { PaginatedResult } from "@/types/campaign-management";
import type {
  AdminCampaignInquiryDetail,
  AdminCampaignInquiryListItem,
  CampaignInquiryStatus,
} from "@/types/campaign-inquiry";

export interface ListCampaignInquiriesParams {
  status?: CampaignInquiryStatus;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface UpdateCampaignInquiryStatusPayload {
  status: CampaignInquiryStatus;
  adminNotes?: string;
}

/// Admin-only. Deliberately does not expose the public
/// `POST /api/campaign-inquiries` submission endpoint — that stays
/// reachable only via campaign-intake.service.ts (still a frontend-only
/// demo until Task 39), never through this service.
export const adminCampaignInquiriesService = {
  list: (params: ListCampaignInquiriesParams = {}) =>
    apiClient.get<PaginatedResult<AdminCampaignInquiryListItem>>(
      `/api/admin/campaign-inquiries${toQueryString(params)}`,
    ),

  get: (id: string) => apiClient.get<{ inquiry: AdminCampaignInquiryDetail }>(`/api/admin/campaign-inquiries/${id}`),

  updateStatus: (id: string, payload: UpdateCampaignInquiryStatusPayload) =>
    apiClient.post<{ inquiry: AdminCampaignInquiryDetail }>(`/api/admin/campaign-inquiries/${id}/status`, payload),
};
