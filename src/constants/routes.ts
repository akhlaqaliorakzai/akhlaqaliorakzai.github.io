export const ROUTES = {
  home: "/",
  projects: "/projects",
  projectDetails: (slug: string) => `/projects/${slug}`,
  creators: "/creators",
  creatorDetails: (slug: string) => `/creators/${slug}`,
  tracking: "/tracking",
  startCampaign: "/start-campaign",
  login: "/login",
  join: "/join",
  acceptInvite: (token: string) => `/accept-invite/${token}`,
} as const;
