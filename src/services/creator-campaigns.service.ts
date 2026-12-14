import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type {
  Campaign,
  CampaignApplication,
  CampaignDeliverable,
  CampaignParticipant,
  CampaignPlatform,
  CreatorDashboardStats,
  PaginatedResult,
  Submission,
} from "@/types/campaign-management";

export const creatorCampaignsService = {
  list: (params: { search?: string; platform?: CampaignPlatform; page?: number; pageSize?: number } = {}) =>
    apiClient.get<PaginatedResult<Campaign>>(`/api/creators/campaigns${toQueryString(params)}`),

  get: (id: string) => apiClient.get<{ campaign: Campaign }>(`/api/creators/campaigns/${id}`),

  dashboard: () => apiClient.get<{ stats: CreatorDashboardStats }>("/api/creators/campaigns/dashboard"),

  apply: (campaignId: string, message?: string) =>
    apiClient.post<{ application: CampaignApplication }>(`/api/creators/campaigns/${campaignId}/apply`, {
      message,
    }),

  myApplications: () =>
    apiClient.get<{ applications: CampaignApplication[] }>("/api/creators/campaigns/applications/mine"),

  withdrawApplication: (applicationId: string) =>
    apiClient.post<{ ok: true }>(`/api/creators/campaigns/applications/${applicationId}/withdraw`),

  myParticipations: () =>
    apiClient.get<{ participations: CampaignParticipant[] }>("/api/creators/campaigns/participations/mine"),

  listDeliverables: (campaignId: string) =>
    apiClient.get<{ deliverables: CampaignDeliverable[] }>(`/api/creators/campaigns/${campaignId}/deliverables`),

  submit: (
    campaignId: string,
    payload: { deliverableId: string; postUrl: string; platform: CampaignPlatform; caption?: string; notes?: string },
  ) => apiClient.post<{ submission: Submission }>(`/api/creators/campaigns/${campaignId}/submissions`, payload),

  mySubmissions: () => apiClient.get<{ submissions: Submission[] }>("/api/creators/campaigns/submissions/mine"),

  getSubmission: (submissionId: string) =>
    apiClient.get<{ submission: Submission }>(`/api/creators/campaigns/submissions/${submissionId}`),
};
