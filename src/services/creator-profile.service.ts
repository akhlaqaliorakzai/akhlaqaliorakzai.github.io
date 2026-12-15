import { apiClient } from "./api-client";
import type { CampaignPlatform } from "@/types/campaign-management";
import type {
  CreatorProfileDetail,
  CreatorSocialAccount,
  LatestMetricsEntry,
  SocialMetricSubmission,
} from "@/types/social";

export interface UpdateCreatorProfileInput {
  displayName?: string;
  countryRegion?: string;
  bio?: string;
}

export interface SubmitSocialMetricsInput {
  followerCount?: number;
  followingCount?: number;
  postCount?: number;
  evidenceUrl?: string;
}

interface MeResponse {
  profile: CreatorProfileDetail;
  onboardingComplete: boolean;
  profileCompleteness: number;
}

/** Thin wrapper over backend/src/modules/creators/creators.routes.ts (the "/me*" routes) + modules/social/*. */
export const creatorProfileService = {
  async getMe(): Promise<MeResponse> {
    return apiClient.get<MeResponse>("/api/creators/me");
  },

  async updateMe(input: UpdateCreatorProfileInput): Promise<MeResponse> {
    return apiClient.patch<MeResponse>("/api/creators/me", input);
  },

  async listSocialAccounts(): Promise<CreatorSocialAccount[]> {
    const { accounts } = await apiClient.get<{ accounts: CreatorSocialAccount[] }>("/api/creators/me/social-accounts");
    return accounts;
  },

  async upsertSocialAccount(platform: CampaignPlatform, profileUrl: string): Promise<CreatorSocialAccount> {
    const { account } = await apiClient.put<{ account: CreatorSocialAccount }>(
      `/api/creators/me/social-accounts/${platform}`,
      { profileUrl },
    );
    return account;
  },

  async submitMetrics(platform: CampaignPlatform, input: SubmitSocialMetricsInput): Promise<SocialMetricSubmission> {
    const { submission } = await apiClient.post<{ submission: SocialMetricSubmission }>(
      `/api/creators/me/social-accounts/${platform}/metrics`,
      input,
    );
    return submission;
  },

  async listMetricSubmissions(platform: CampaignPlatform): Promise<SocialMetricSubmission[]> {
    const { submissions } = await apiClient.get<{ submissions: SocialMetricSubmission[] }>(
      `/api/creators/me/social-accounts/${platform}/metrics`,
    );
    return submissions;
  },

  async getLatestMetrics(): Promise<LatestMetricsEntry[]> {
    const { metrics } = await apiClient.get<{ metrics: LatestMetricsEntry[] }>("/api/creators/me/metrics");
    return metrics;
  },

  /** YouTube-only for now — the one platform with a genuinely free, official statistics API. See docs/PHASE5_CREATOR_DISCOVERY.md. */
  async syncSocialAccount(
    platform: CampaignPlatform,
  ): Promise<{ account: CreatorSocialAccount; submission: SocialMetricSubmission }> {
    return apiClient.post(`/api/creators/me/social-accounts/${platform}/sync`);
  },
};
