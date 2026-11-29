import { simulateLatency } from "./async";

export interface BrandIntakePayload {
  role: "brand";
  name: string;
  email: string;
  company: string;
  website: string;
  objective: string;
  budgetRange: string;
  details: string;
}

export interface CreatorIntakePayload {
  role: "creator";
  name: string;
  email: string;
  profileUrl: string;
  category: string;
  audienceSize: string;
  details: string;
}

export type CampaignIntakePayload = BrandIntakePayload | CreatorIntakePayload;

export interface CampaignIntakeResult {
  success: true;
  referenceId: string;
}

export const campaignIntakeService = {
  async submit(payload: CampaignIntakePayload): Promise<CampaignIntakeResult> {
    await simulateLatency(700);
    return {
      success: true,
      referenceId: `CL-${payload.role === "brand" ? "BRD" : "CRT"}-${Math.floor(
        Math.random() * 9000 + 1000,
      )}`,
    };
  },
};
