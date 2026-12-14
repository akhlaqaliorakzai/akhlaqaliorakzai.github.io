import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type {
  BrandDashboardStats,
  Campaign,
  CampaignParticipant,
  CampaignStatus,
  PaginatedResult,
  Submission,
} from "@/types/campaign-management";

export const brandCampaignsService = {
  list: (params: { search?: string; status?: CampaignStatus; page?: number; pageSize?: number } = {}) =>
    apiClient.get<PaginatedResult<Campaign>>(`/api/brands/campaigns${toQueryString(params)}`),

  get: (id: string) => apiClient.get<{ campaign: Campaign }>(`/api/brands/campaigns/${id}`),

  dashboard: () => apiClient.get<{ stats: BrandDashboardStats }>("/api/brands/campaigns/dashboard"),

  listParticipants: (campaignId: string) =>
    apiClient.get<{ participants: CampaignParticipant[] }>(`/api/brands/campaigns/${campaignId}/participants`),

  listSubmissions: (params: { campaignId?: string; status?: string; page?: number; pageSize?: number } = {}) =>
    apiClient.get<PaginatedResult<Submission>>(`/api/brands/campaigns/submissions/list${toQueryString(params)}`),

  reviewSubmission: (submissionId: string, action: "APPROVE" | "REJECT" | "REQUEST_CHANGES", comments?: string) =>
    apiClient.post<{ submission: Submission }>(`/api/brands/campaigns/submissions/${submissionId}/review`, {
      action,
      comments,
    }),
};
