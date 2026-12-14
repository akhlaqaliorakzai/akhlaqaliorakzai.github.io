import { AtSign, BarChart3, Coins, Instagram, Youtube } from "lucide-react";
import type { CampaignPlatform } from "@/types/campaign-management";

/**
 * Deliberately separate from `constants/platform-icons.tsx` — that map
 * serves the public marketplace's decorative `Platform` union (6 values,
 * different casing). This one matches the backend's `SocialPlatform` enum
 * (5 values) used by every campaign/deliverable/submission platform field.
 */
export const CAMPAIGN_PLATFORM_META: Record<CampaignPlatform, { label: string; icon: typeof AtSign }> = {
  X: { label: "X", icon: AtSign },
  YOUTUBE: { label: "YouTube", icon: Youtube },
  INSTAGRAM: { label: "Instagram", icon: Instagram },
  COINMARKETCAP: { label: "CoinMarketCap", icon: Coins },
  BINANCE_SQUARE: { label: "Binance Square", icon: BarChart3 },
};

export const CAMPAIGN_PLATFORM_OPTIONS: CampaignPlatform[] = [
  "X",
  "YOUTUBE",
  "INSTAGRAM",
  "COINMARKETCAP",
  "BINANCE_SQUARE",
];
