import { CREATORS, getCreatorBySlug, getTopCreators } from "@/data/creators";
import type { Creator, ProjectCategory } from "@/types";
import { simulateLatency } from "./async";

export type CreatorSort = "rank" | "engagement" | "reach" | "rate";

export interface CreatorQuery {
  search?: string;
  category?: ProjectCategory | "All";
  sort?: CreatorSort;
}

function sortCreators(creators: Creator[], sort: CreatorSort = "rank"): Creator[] {
  const sorted = [...creators];
  switch (sort) {
    case "engagement":
      return sorted.sort((a, b) => b.engagementRate - a.engagementRate);
    case "reach":
      return sorted.sort((a, b) => b.audienceSize - a.audienceSize);
    case "rate":
      return sorted.sort((a, b) => b.ratePerPost - a.ratePerPost);
    default:
      return sorted.sort((a, b) => a.rank - b.rank);
  }
}

export const creatorsService = {
  async list(query: CreatorQuery = {}): Promise<Creator[]> {
    await simulateLatency();

    const filtered = CREATORS.filter((creator) => {
      if (query.category && query.category !== "All" && !creator.categories.includes(query.category)) {
        return false;
      }
      if (query.search) {
        const q = query.search.toLowerCase();
        const haystack = `${creator.name} ${creator.handle} ${creator.categories.join(" ")}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return sortCreators(filtered, query.sort);
  },

  async getTop(limit = 4): Promise<Creator[]> {
    await simulateLatency(150);
    return getTopCreators(limit);
  },

  async getBySlug(slug: string): Promise<Creator | undefined> {
    await simulateLatency(150);
    return getCreatorBySlug(slug);
  },
};
