import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type { PaginatedResult } from "@/types/campaign-management";
import type { AdminSocialMetricSubmission, MetricReviewStatus } from "@/types/social";

export interface ListSocialMetricsParams {
  status?: MetricReviewStatus;
  page?: number;
  pageSize?: number;
}

/** Thin wrapper over backend/src/modules/social/admin-social-metrics.routes.ts. */
export const adminSocialMetricsService = {
  async list(params: ListSocialMetricsParams = {}): Promise<PaginatedResult<AdminSocialMetricSubmission>> {
    return apiClient.get(`/api/admin/social-metrics${toQueryString(params)}`);
  },

  async review(
    submissionId: string,
    decision: "APPROVED" | "REJECTED",
    reviewNote?: string,
  ): Promise<{ submission: AdminSocialMetricSubmission }> {
    return apiClient.post(`/api/admin/social-metrics/${submissionId}/review`, { decision, reviewNote });
  },
};
