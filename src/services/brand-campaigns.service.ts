import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type {
  BrandDashboardStats,
  Campaign,
  CampaignDeliverable,
  CampaignParticipant,
  CampaignPlatform,
  CampaignReview,
  CampaignReviewStatus,
  CampaignStatus,
  PaginatedResult,
  Submission,
} from "@/types/campaign-management";

/** Everything here is optional — a Brand can save a bare "title only" draft and fill the rest in later. See `submitForReview` for where the real minimums are actually enforced. */
export interface CreateBrandCampaignPayload {
  title: string;
  description?: string | null;
  objective?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  applicationDeadline?: string | null;
  requirements?: string[];
  eligibilityCriteria?: string[];
  targetPlatforms?: CampaignPlatform[];
  deliverableSummary?: string | null;
  referenceLinks?: string[];
  budgetAmount?: number | null;
  currency?: string;
  participantLimit?: number | null;
  submissionInstructions?: string | null;
  // Deliberately no brandId/status/requiresBrandApproval — see the backend
  // schema's own comment for why.
}

export type UpdateBrandCampaignPayload = Partial<CreateBrandCampaignPayload>;

export const brandCampaignsService = {
  list: (
    params: {
      search?: string;
      status?: CampaignStatus;
      reviewStatus?: CampaignReviewStatus;
      page?: number;
      pageSize?: number;
    } = {},
  ) => apiClient.get<PaginatedResult<Campaign>>(`/api/brands/campaigns${toQueryString(params)}`),

  get: (id: string) =>
    apiClient.get<{ campaign: Campaign; reviews: CampaignReview[] }>(`/api/brands/campaigns/${id}`),

  create: (payload: CreateBrandCampaignPayload) =>
    apiClient.post<{ campaign: Campaign }>("/api/brands/campaigns", payload),

  update: (id: string, payload: UpdateBrandCampaignPayload) =>
    apiClient.patch<{ campaign: Campaign }>(`/api/brands/campaigns/${id}`, payload),

  submitForReview: (id: string) => apiClient.post<{ campaign: Campaign }>(`/api/brands/campaigns/${id}/submit`, {}),

  withdrawReview: (id: string) => apiClient.post<{ campaign: Campaign }>(`/api/brands/campaigns/${id}/withdraw`, {}),

  listDeliverables: (campaignId: string) =>
    apiClient.get<{ deliverables: CampaignDeliverable[] }>(`/api/brands/campaigns/${campaignId}/deliverables`),

  createDeliverable: (
    campaignId: string,
    payload: {
      title: string;
      description?: string;
      platform?: CampaignPlatform | null;
      instructions?: string;
      dueDate?: string | null;
      sortOrder?: number;
    },
  ) =>
    apiClient.post<{ deliverable: CampaignDeliverable }>(
      `/api/brands/campaigns/${campaignId}/deliverables`,
      payload,
    ),

  updateDeliverable: (
    deliverableId: string,
    payload: Partial<{
      title: string;
      description: string;
      platform: CampaignPlatform | null;
      instructions: string;
      dueDate: string | null;
      sortOrder: number;
    }>,
  ) =>
    apiClient.patch<{ deliverable: CampaignDeliverable }>(
      `/api/brands/campaigns/deliverables/${deliverableId}`,
      payload,
    ),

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
