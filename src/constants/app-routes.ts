/**
 * Routes for the authenticated application shell (`/app/*`), mirroring the
 * flat object + path-builder convention already used by `ROUTES` in
 * `src/constants/routes.ts`. Kept separate from `ROUTES` because these are
 * role-gated (see `AppLayout` / `RouteGuard`), not public marketing pages.
 */
export const APP_ROUTES = {
  root: "/app",
  unauthorized: "/app/unauthorized",
  /** Role-agnostic — any authenticated role has its own notifications (see NotificationBell / notifications.service.ts). */
  notifications: "/app/notifications",

  creator: {
    root: "/app/creator",
    profile: "/app/creator/profile",
    analytics: "/app/creator/analytics",
    campaigns: "/app/creator/campaigns",
    /**
     * The Campaigns page's three tabs (Discover/My Applications/My
     * Campaigns) are client-side `Tabs` state, not separate routes —
     * `CreatorCampaignsPage` reads this `?tab=` param to open on a specific
     * one instead of always defaulting to Discover.
     */
    campaignsTab: (tab: "applications" | "mine") => `/app/creator/campaigns?tab=${tab}`,
    campaignDetail: (id: string) => `/app/creator/campaigns/${id}`,
    earnings: "/app/creator/earnings",
    referrals: "/app/creator/referrals",
    wallet: "/app/creator/wallet",
  },

  brand: {
    root: "/app/brand",
    profile: "/app/brand/profile",
    campaigns: "/app/brand/campaigns",
    campaignNew: "/app/brand/campaigns/new",
    campaignDetail: (id: string) => `/app/brand/campaigns/${id}`,
    campaignEdit: (id: string) => `/app/brand/campaigns/${id}/edit`,
    billing: "/app/brand/billing",
    billingInvoiceDetail: (id: string) => `/app/brand/billing/${id}`,
  },

  admin: {
    root: "/app/admin",
    creators: "/app/admin/creators",
    creatorDetail: (id: string) => `/app/admin/creators/${id}`,
    brands: "/app/admin/brands",
    inquiries: "/app/admin/inquiries",
    inquiryDetail: (id: string) => `/app/admin/inquiries/${id}`,
    campaigns: "/app/admin/campaigns",
    campaignNew: "/app/admin/campaigns/new",
    campaignDetail: (id: string) => `/app/admin/campaigns/${id}`,
    campaignEdit: (id: string) => `/app/admin/campaigns/${id}/edit`,
    submissions: "/app/admin/submissions",
    socialMetrics: "/app/admin/social-metrics",
    referrals: "/app/admin/referrals",
    payouts: "/app/admin/payouts",
    /**
     * The Payouts page's two tabs (Payment records/Creator wallets) are
     * client-side `Tabs` state, not separate routes — `AdminPayoutsPage`
     * reads `?tab=` the same way `creator.campaignsTab` does above.
     * `creatorProfileId` is read by `AdminPaymentsPanel`/`AdminWalletsList`
     * themselves to pre-filter to one creator — see
     * admin-creator-detail-page.tsx for the link that uses these.
     */
    payoutsForCreator: (creatorProfileId: string) => `/app/admin/payouts?creatorProfileId=${creatorProfileId}`,
    walletsForCreator: (creatorProfileId: string) =>
      `/app/admin/payouts?tab=wallets&creatorProfileId=${creatorProfileId}`,
    auditLog: "/app/admin/audit-log",
    account: "/app/admin/account",
    billing: "/app/admin/billing",
    billingNew: "/app/admin/billing/new",
    billingInvoiceDetail: (id: string) => `/app/admin/billing/${id}`,
  },
} as const;
