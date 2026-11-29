export const HOME_SECTIONS = {
  hero: "home",
  featuredProjects: "featured-projects",
  creatorLeaderboard: "creator-leaderboard",
  howItWorks: "how-it-works",
  campaignPerformance: "campaign-performance",
  benefits: "benefits",
  pricing: "pricing",
  faq: "faq",
  startCampaign: "start-campaign",
} as const;

export type HomeSectionId = (typeof HOME_SECTIONS)[keyof typeof HOME_SECTIONS];

/** Document order, used for scroll-spy tie-breaking. */
export const HOME_SECTION_ORDER: HomeSectionId[] = [
  HOME_SECTIONS.hero,
  HOME_SECTIONS.featuredProjects,
  HOME_SECTIONS.creatorLeaderboard,
  HOME_SECTIONS.howItWorks,
  HOME_SECTIONS.campaignPerformance,
  HOME_SECTIONS.benefits,
  HOME_SECTIONS.pricing,
  HOME_SECTIONS.faq,
  HOME_SECTIONS.startCampaign,
];
