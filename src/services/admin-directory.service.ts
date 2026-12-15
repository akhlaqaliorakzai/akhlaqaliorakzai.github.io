import { apiClient } from "./api-client";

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

/** Thin wrapper for the Phase 1 admin directory endpoints (backend/src/modules/admin/admin.routes.ts) — used wherever the Phase 2 UI needs to pick a brand or creator (e.g. the campaign create form's brand selector, assigning a creator directly to a campaign). */
export const adminDirectoryService = {
  listBrands: () => apiClient.get<{ brands: AdminBrandListItem[] }>("/api/admin/brands"),
  listCreators: () => apiClient.get<{ creators: AdminCreatorListItem[] }>("/api/admin/creators"),
};
