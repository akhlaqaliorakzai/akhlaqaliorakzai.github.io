export type ProjectCategory =
  | "DeFi"
  | "NFTs"
  | "Gaming"
  | "AI"
  | "Trading"
  | "Infrastructure"
  | "SocialFi";

export type CampaignStatus = "open" | "filling-fast" | "upcoming" | "closed";

export type Platform = "X" | "YouTube" | "TikTok" | "Instagram" | "Farcaster" | "Discord";

export interface Project {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: ProjectCategory;
  status: CampaignStatus;
  platforms: Platform[];
  rewardPool: number;
  opportunities: number;
  ratePerPost: number;
  deadline: string;
  tags: string[];
  featured: boolean;
  createdAt: string;
  requirements: string[];
  eligibility: string[];
  objectives: string[];
  submissionInstructions: string;
  chain: string;
}
