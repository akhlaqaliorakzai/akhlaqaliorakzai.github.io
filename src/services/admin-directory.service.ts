import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type { PaginatedResult } from "@/types/campaign-management";
import type { AdminCreatorDetail, AdminCreatorSearchResult } from "@/types/admin-creator";
import type { SocialAccountStatus } from "@/types/social";
import type { CampaignPlatform } from "@/types/campaign-management";

export interface AdminBrandListItem {
  id: string;
  companyName: string;
  contactName: string;
  user: { email: string; isActive: boolean; createdAt: string };
}

export interface AdminCreatorListItem {
  id: string;
  displayName: string;
  // Nullable since Phase 3: a Creator who registered via Google may not
  // have filled this in yet — see docs/SOCIAL_AUTH_AND_ANALYTICS.md.
  countryRegion: string | null;
  user: { email: string; isActive: boolean; createdAt: string };
}

export interface SearchCreatorsParams {
  search?: string;
  countryRegion?: string;
  platform?: CampaignPlatform;
  verificationStatus?: SocialAccountStatus;
  page?: number;
  pageSize?: number;
}

/** Thin wrapper for the Phase 1 admin directory endpoints (backend/src/modules/admin/admin.routes.ts) — used wherever the Phase 2 UI needs to pick a brand or creator (e.g. the campaign create form's brand selector, assigning a creator directly to a campaign). */
export const adminDirectoryService = {
  listBrands: () => apiClient.get<{ brands: AdminBrandListItem[] }>("/api/admin/brands"),
  listCreators: () => apiClient.get<{ creators: AdminCreatorListItem[] }>("/api/admin/creators"),

  /** Phase 5: the searchable/filterable/paginated creator directory — deliberately a separate endpoint from `listCreators` above so existing picker dropdowns never had to change shape. */
  searchCreators: (params: SearchCreatorsParams = {}): Promise<PaginatedResult<AdminCreatorSearchResult>> =>
    apiClient.get(`/api/admin/creators/search${toQueryString(params)}`),

  getCreatorDetail: (id: string): Promise<AdminCreatorDetail> => apiClient.get(`/api/admin/creators/${id}`),
};
