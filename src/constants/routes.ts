export const ROUTES = {
  home: "/",
  projects: "/projects",
  projectDetails: (slug: string) => `/projects/${slug}`,
  creators: "/creators",
  creatorDetails: (slug: string) => `/creators/${slug}`,
  tracking: "/tracking",
  startCampaign: "/start-campaign",
} as const;
