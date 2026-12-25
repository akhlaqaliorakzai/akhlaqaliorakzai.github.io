import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type { PaginatedResult } from "@/types/campaign-management";
import type { AdminCreatorDetail, AdminCreatorSearchResult } from "@/types/admin-creator";
import type { AdminBrandInvitation, AuditAction, AuditLogEntry } from "@/types/admin-account";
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

export interface SearchBrandsParams {
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface CreateBrandInvitationParams {
  email: string;
  companyName: string;
  contactName: string;
  referredByCreatorId?: string;
}

export interface ListAuditLogParams {
  action?: AuditAction;
  targetType?: string;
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

  /** The searchable/paginated brand directory — deliberately a separate endpoint from `listBrands` above (same reasoning as `searchCreators`): the invoice-creation and campaign-creation brand pickers depend on `listBrands`'s exact flat shape and must never see it change. */
  searchBrands: (params: SearchBrandsParams = {}): Promise<PaginatedResult<AdminBrandListItem>> =>
    apiClient.get(`/api/admin/brands/search${toQueryString(params)}`),

  getCreatorDetail: (id: string): Promise<AdminCreatorDetail> => apiClient.get(`/api/admin/creators/${id}`),

  /** Phase 6: closes the "no admin UI exists yet" gap for brand onboarding — the backend endpoints below have existed since Phase 1. */
  createBrandInvitation: (
    input: CreateBrandInvitationParams,
  ): Promise<{ invitation: { id: string; email: string; companyName: string; expiresAt: string }; rawToken: string }> =>
    apiClient.post("/api/admin/brand-invitations", input),

  listBrandInvitations: (): Promise<{ invitations: AdminBrandInvitation[] }> =>
    apiClient.get("/api/admin/brand-invitations"),

  revokeBrandInvitation: (id: string): Promise<{ invitation: AdminBrandInvitation }> =>
    apiClient.post(`/api/admin/brand-invitations/${id}/revoke`),

  /** Phase 6: the trigger side of an enforcement mechanism that already existed (require-auth.ts re-checks User.isActive on every request). */
  setCreatorActiveStatus: (
    creatorProfileId: string,
    isActive: boolean,
  ): Promise<{ user: { id: string; email: string; role: string; isActive: boolean } }> =>
    apiClient.post(`/api/admin/creators/${creatorProfileId}/status`, { isActive }),

  setBrandActiveStatus: (
    brandProfileId: string,
    isActive: boolean,
  ): Promise<{ user: { id: string; email: string; role: string; isActive: boolean } }> =>
    apiClient.post(`/api/admin/brands/${brandProfileId}/status`, { isActive }),

  /** Phase 6: a read-only viewer over audit log rows that every prior phase already wrote. */
  listAuditLog: (params: ListAuditLogParams = {}): Promise<PaginatedResult<AuditLogEntry>> =>
    apiClient.get(`/api/admin/audit-log${toQueryString(params)}`),
};
