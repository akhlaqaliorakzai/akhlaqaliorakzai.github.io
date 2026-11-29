import { FAQ_ITEMS } from "@/data/faq";
import type { FaqItem } from "@/types";
import { simulateLatency } from "./async";

export const faqService = {
  async list(): Promise<FaqItem[]> {
    await simulateLatency(100);
    return FAQ_ITEMS;
  },
};
