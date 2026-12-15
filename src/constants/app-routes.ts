/**
 * Routes for the authenticated application shell (`/app/*`), mirroring the
 * flat object + path-builder convention already used by `ROUTES` in
 * `src/constants/routes.ts`. Kept separate from `ROUTES` because these are
 * role-gated (see `AppLayout` / `RouteGuard`), not public marketing pages.
 */
export const APP_ROUTES = {
  root: "/app",
  unauthorized: "/app/unauthorized",

  creator: {
    root: "/app/creator",
    profile: "/app/creator/profile",
    analytics: "/app/creator/analytics",
    campaigns: "/app/creator/campaigns",
    campaignDetail: (id: string) => `/app/creator/campaigns/${id}`,
    earnings: "/app/creator/earnings",
    referrals: "/app/creator/referrals",
    wallet: "/app/creator/wallet",
    impactCard: "/app/creator/impact-card",
  },

  brand: {
    root: "/app/brand",
    profile: "/app/brand/profile",
    campaigns: "/app/brand/campaigns",
    campaignDetail: (id: string) => `/app/brand/campaigns/${id}`,
  },

  admin: {
    root: "/app/admin",
    creators: "/app/admin/creators",
    creatorDetail: (id: string) => `/app/admin/creators/${id}`,
    brands: "/app/admin/brands",
    campaigns: "/app/admin/campaigns",
    campaignNew: "/app/admin/campaigns/new",
    campaignDetail: (id: string) => `/app/admin/campaigns/${id}`,
    campaignEdit: (id: string) => `/app/admin/campaigns/${id}/edit`,
    submissions: "/app/admin/submissions",
    socialMetrics: "/app/admin/social-metrics",
    referrals: "/app/admin/referrals",
    payouts: "/app/admin/payouts",
    successStories: "/app/admin/success-stories",
    support: "/app/admin/support",
    auditLog: "/app/admin/audit-log",
  },
} as const;
