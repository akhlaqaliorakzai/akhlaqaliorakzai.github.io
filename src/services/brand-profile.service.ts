import { apiClient } from "./api-client";

export interface BrandProfile {
  id: string;
  userId: string;
  companyName: string;
  contactName: string;
  websiteUrl: string | null;
  referredByCreatorId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateBrandProfileInput {
  companyName?: string;
  contactName?: string;
  websiteUrl?: string;
}

/** Thin wrapper over backend/src/modules/brands/brands.routes.ts's "/me" routes. */
export const brandProfileService = {
  async getMe(): Promise<BrandProfile> {
    const { profile } = await apiClient.get<{ profile: BrandProfile }>("/api/brands/me");
    return profile;
  },

  async updateMe(input: UpdateBrandProfileInput): Promise<BrandProfile> {
    const { profile } = await apiClient.patch<{ profile: BrandProfile }>("/api/brands/me", input);
    return profile;
  },
};
