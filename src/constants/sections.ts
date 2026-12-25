export const HOME_SECTIONS = {
  hero: "home",
  projects: "projects",
  brands: "brands",
  creators: "creators",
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
  HOME_SECTIONS.projects,
  HOME_SECTIONS.brands,
  HOME_SECTIONS.creators,
  HOME_SECTIONS.howItWorks,
  HOME_SECTIONS.campaignPerformance,
  HOME_SECTIONS.benefits,
  HOME_SECTIONS.pricing,
  HOME_SECTIONS.faq,
  HOME_SECTIONS.startCampaign,
];
