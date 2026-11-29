import { PRICING_PLANS } from "@/data/pricing";
import type { PricingPlan } from "@/types";
import { simulateLatency } from "./async";

export const pricingService = {
  async list(): Promise<PricingPlan[]> {
    await simulateLatency(100);
    return PRICING_PLANS;
  },
};
