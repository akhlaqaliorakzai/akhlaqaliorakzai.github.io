import type { Platform, ProjectCategory } from "./project";

export interface CreatorContentItem {
  id: string;
  title: string;
  platform: Platform;
  publishedAt: string;
  views: number;
}

export interface CreatorCampaignRecord {
  projectSlug: string;
  projectName: string;
  impressions: number;
  clicks: number;
  walletActions: number;
  payout: number;
}

export interface Creator {
  id: string;
  slug: string;
  name: string;
  handle: string;
  bio: string;
  primaryPlatform: Platform;
  platforms: Platform[];
  categories: ProjectCategory[];
  audienceSize: number;
  engagementRate: number;
  avgReach: number;
  ratePerPost: number;
  rank: number;
  rankChange: number;
  verified: boolean;
  joinedAt: string;
  recentContent: CreatorContentItem[];
  campaignHistory: CreatorCampaignRecord[];
}
