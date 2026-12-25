import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type {
  AdminDashboardStats,
  Campaign,
  CampaignApplication,
  CampaignDeliverable,
  CampaignParticipant,
  CampaignPlatform,
  CampaignReview,
  CampaignReviewStatus,
  CampaignStatus,
  PaginatedResult,
  Submission,
} from "@/types/campaign-management";

export interface ListCampaignsParams {
  search?: string;
  status?: CampaignStatus;
  reviewStatus?: CampaignReviewStatus;
  brandId?: string;
  platform?: CampaignPlatform;
  page?: number;
  pageSize?: number;
}

export interface CreateCampaignPayload {
  brandId: string;
  title: string;
  description: string;
  objective: string;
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
  requiresBrandApproval?: boolean;
  status?: "DRAFT" | "ACTIVE";
}

export type UpdateCampaignPayload = Partial<Omit<CreateCampaignPayload, "brandId" | "status">>;

export const adminCampaignsService = {
  list: (params: ListCampaignsParams = {}) =>
    apiClient.get<PaginatedResult<Campaign>>(`/api/admin/campaigns${toQueryString(params)}`),

  get: (id: string) =>
    apiClient.get<{ campaign: Campaign; reviews: CampaignReview[] }>(`/api/admin/campaigns/${id}`),

  create: (payload: CreateCampaignPayload) =>
    apiClient.post<{ campaign: Campaign }>("/api/admin/campaigns", payload),

  update: (id: string, payload: UpdateCampaignPayload) =>
    apiClient.patch<{ campaign: Campaign }>(`/api/admin/campaigns/${id}`, payload),

  changeStatus: (id: string, status: CampaignStatus) =>
    apiClient.post<{ campaign: Campaign }>(`/api/admin/campaigns/${id}/status`, { status }),

  /** Admin's decision on a Brand-submitted campaign (Phase 3) — distinct from `changeStatus` above, which still has to be called separately to actually activate the campaign once approved. */
  reviewCampaign: (id: string, action: "APPROVE" | "REJECT" | "REQUEST_CHANGES", comments?: string) =>
    apiClient.post<{ campaign: Campaign }>(`/api/admin/campaigns/${id}/review`, { action, comments }),

  dashboard: () => apiClient.get<{ stats: AdminDashboardStats }>("/api/admin/campaigns/dashboard"),

  listDeliverables: (campaignId: string) =>
    apiClient.get<{ deliverables: CampaignDeliverable[] }>(`/api/admin/campaigns/${campaignId}/deliverables`),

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
      `/api/admin/campaigns/${campaignId}/deliverables`,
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
      `/api/admin/campaigns/deliverables/${deliverableId}`,
      payload,
    ),

  listApplications: (params: { campaignId?: string; status?: string; page?: number; pageSize?: number } = {}) =>
    apiClient.get<PaginatedResult<CampaignApplication>>(`/api/admin/campaigns/applications/list${toQueryString(params)}`),

  decideApplication: (applicationId: string, decision: "ACCEPTED" | "REJECTED", reviewNote?: string) =>
    apiClient.post<{ application: CampaignApplication }>(
      `/api/admin/campaigns/applications/${applicationId}/decision`,
      { decision, reviewNote },
    ),

  listParticipants: (campaignId: string) =>
    apiClient.get<{ participants: CampaignParticipant[] }>(`/api/admin/campaigns/${campaignId}/participants`),

  assignParticipant: (campaignId: string, creatorProfileId: string) =>
    apiClient.post<{ participant: CampaignParticipant }>(`/api/admin/campaigns/${campaignId}/participants`, {
      creatorProfileId,
    }),

  removeParticipant: (participantId: string, reason?: string) =>
    apiClient.post<{ participant: CampaignParticipant }>(
      `/api/admin/campaigns/participants/${participantId}/remove`,
      { reason },
    ),

  listSubmissions: (params: { campaignId?: string; status?: string; page?: number; pageSize?: number } = {}) =>
    apiClient.get<PaginatedResult<Submission>>(`/api/admin/campaigns/submissions/list${toQueryString(params)}`),

  reviewSubmission: (
    submissionId: string,
    action: "APPROVE" | "REJECT" | "REQUEST_CHANGES" | "FORWARD_TO_BRAND",
    comments?: string,
  ) =>
    apiClient.post<{ submission: Submission }>(`/api/admin/campaigns/submissions/${submissionId}/review`, {
      action,
      comments,
    }),
};
