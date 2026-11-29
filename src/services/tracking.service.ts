import { CAMPAIGN_OVERVIEW } from "@/data/tracking";
import type { CampaignOverview } from "@/types";
import { simulateLatency } from "./async";

export const trackingService = {
  async getOverview(): Promise<CampaignOverview> {
    await simulateLatency(300);
    return CAMPAIGN_OVERVIEW;
  },
};
