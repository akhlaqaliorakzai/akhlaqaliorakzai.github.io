import { createBrowserRouter } from "react-router-dom";
import { lazy, Suspense } from "react";
import { RootLayout } from "@/app/layouts/root-layout";
import { AppLayout } from "@/app/layouts/app-layout";
import { AppIndexRedirect } from "@/app/layouts/app-index-redirect";
import { RouteGuard } from "@/app/layouts/route-guard";
import { LegacySectionRedirect } from "@/app/layouts/legacy-section-redirect";
import { ROUTES } from "@/constants/routes";
import { APP_ROUTES } from "@/constants/app-routes";
import { HOME_SECTIONS } from "@/constants/sections";
import { PageLoader } from "@/components/shared/page-loader";

const HomePage = lazy(() => import("@/pages/home-page"));
const TrackingPage = lazy(() => import("@/pages/tracking-page"));
const StartCampaignPage = lazy(() => import("@/pages/start-campaign-page"));
const LoginPage = lazy(() => import("@/pages/login-page"));
const JoinPage = lazy(() => import("@/pages/join-page"));
const AcceptInvitePage = lazy(() => import("@/pages/accept-invite-page"));
const UnauthorizedPage = lazy(() => import("@/pages/unauthorized-page"));
const NotificationsPage = lazy(() => import("@/pages/notifications-page"));
const PortalNotFoundPage = lazy(() => import("@/pages/portal-not-found-page"));
const NotFoundPage = lazy(() => import("@/pages/not-found-page"));

const CreatorOverviewPage = lazy(() => import("@/pages/creator/creator-overview-page"));
const CreatorProfilePage = lazy(() => import("@/pages/creator/creator-profile-page"));
const CreatorAnalyticsPage = lazy(() => import("@/pages/creator/creator-analytics-page"));
const CreatorCampaignsPage = lazy(() => import("@/pages/creator/creator-campaigns-page"));
const CreatorCampaignDetailPage = lazy(() => import("@/pages/creator/creator-campaign-detail-page"));
const CreatorEarningsPage = lazy(() => import("@/pages/creator/creator-earnings-page"));
const CreatorReferralsPage = lazy(() => import("@/pages/creator/creator-referrals-page"));
const CreatorWalletPage = lazy(() => import("@/pages/creator/creator-wallet-page"));

const BrandOverviewPage = lazy(() => import("@/pages/brand/brand-overview-page"));
const BrandProfilePage = lazy(() => import("@/pages/brand/brand-profile-page"));
const BrandCampaignsPage = lazy(() => import("@/pages/brand/brand-campaigns-page"));
const BrandCampaignNewPage = lazy(() => import("@/pages/brand/brand-campaign-new-page"));
const BrandCampaignDetailPage = lazy(() => import("@/pages/brand/brand-campaign-detail-page"));
const BrandCampaignEditPage = lazy(() => import("@/pages/brand/brand-campaign-edit-page"));
const BrandBillingPage = lazy(() => import("@/pages/brand/brand-billing-page"));
const BrandBillingDetailPage = lazy(() => import("@/pages/brand/brand-billing-detail-page"));

const AdminOverviewPage = lazy(() => import("@/pages/admin/admin-overview-page"));
const AdminCreatorsPage = lazy(() => import("@/pages/admin/admin-creators-page"));
const AdminCreatorDetailPage = lazy(() => import("@/pages/admin/admin-creator-detail-page"));
const AdminBrandsPage = lazy(() => import("@/pages/admin/admin-brands-page"));
const AdminInquiriesPage = lazy(() => import("@/pages/admin/admin-inquiries-page"));
const AdminInquiryDetailPage = lazy(() => import("@/pages/admin/admin-inquiry-detail-page"));
const AdminCampaignsPage = lazy(() => import("@/pages/admin/admin-campaigns-page"));
const AdminCampaignNewPage = lazy(() => import("@/pages/admin/admin-campaign-new-page"));
const AdminCampaignDetailPage = lazy(() => import("@/pages/admin/admin-campaign-detail-page"));
const AdminCampaignEditPage = lazy(() => import("@/pages/admin/admin-campaign-edit-page"));
const AdminSubmissionsPage = lazy(() => import("@/pages/admin/admin-submissions-page"));
const AdminSocialMetricsPage = lazy(() => import("@/pages/admin/admin-social-metrics-page"));
const AdminReferralsPage = lazy(() => import("@/pages/admin/admin-referrals-page"));
const AdminPayoutsPage = lazy(() => import("@/pages/admin/admin-payouts-page"));
const AdminAuditLogPage = lazy(() => import("@/pages/admin/admin-audit-log-page"));
const AdminAccountPage = lazy(() => import("@/pages/admin/admin-account-page"));
const AdminBillingPage = lazy(() => import("@/pages/admin/admin-billing-page"));
const AdminBillingNewPage = lazy(() => import("@/pages/admin/admin-billing-new-page"));
const AdminBillingDetailPage = lazy(() => import("@/pages/admin/admin-billing-detail-page"));

function withSuspense(element: React.ReactNode) {
  return <Suspense fallback={<PageLoader />}>{element}</Suspense>;
}

export const router = createBrowserRouter(
  [
    {
      element: <RootLayout />,
      children: [
        { path: ROUTES.home, element: withSuspense(<HomePage />) },
        { path: ROUTES.projects, element: <LegacySectionRedirect sectionId={HOME_SECTIONS.projects} /> },
        { path: "/projects/:slug", element: <LegacySectionRedirect sectionId={HOME_SECTIONS.projects} /> },
        { path: ROUTES.creators, element: <LegacySectionRedirect sectionId={HOME_SECTIONS.creators} /> },
        { path: "/creators/:slug", element: <LegacySectionRedirect sectionId={HOME_SECTIONS.creators} /> },
        { path: ROUTES.tracking, element: withSuspense(<TrackingPage />) },
        { path: ROUTES.startCampaign, element: withSuspense(<StartCampaignPage />) },
        { path: ROUTES.login, element: withSuspense(<LoginPage />) },
        { path: ROUTES.join, element: withSuspense(<JoinPage />) },
        { path: "/accept-invite/:token", element: withSuspense(<AcceptInvitePage />) },
        { path: "*", element: withSuspense(<NotFoundPage />) },
      ],
    },
    {
      path: APP_ROUTES.root,
      element: <AppLayout />,
      children: [
        { index: true, element: <AppIndexRedirect /> },
        { path: "unauthorized", element: withSuspense(<UnauthorizedPage />) },
        { path: "notifications", element: withSuspense(<NotificationsPage />) },
        {
          path: "creator",
          element: <RouteGuard role="creator" />,
          children: [
            { index: true, element: withSuspense(<CreatorOverviewPage />) },
            { path: "profile", element: withSuspense(<CreatorProfilePage />) },
            { path: "analytics", element: withSuspense(<CreatorAnalyticsPage />) },
            { path: "campaigns", element: withSuspense(<CreatorCampaignsPage />) },
            { path: "campaigns/:id", element: withSuspense(<CreatorCampaignDetailPage />) },
            { path: "earnings", element: withSuspense(<CreatorEarningsPage />) },
            { path: "referrals", element: withSuspense(<CreatorReferralsPage />) },
            { path: "wallet", element: withSuspense(<CreatorWalletPage />) },
          ],
        },
        {
          path: "brand",
          element: <RouteGuard role="brand" />,
          children: [
            { index: true, element: withSuspense(<BrandOverviewPage />) },
            { path: "profile", element: withSuspense(<BrandProfilePage />) },
            { path: "campaigns", element: withSuspense(<BrandCampaignsPage />) },
            { path: "campaigns/new", element: withSuspense(<BrandCampaignNewPage />) },
            { path: "campaigns/:id", element: withSuspense(<BrandCampaignDetailPage />) },
            { path: "campaigns/:id/edit", element: withSuspense(<BrandCampaignEditPage />) },
            { path: "billing", element: withSuspense(<BrandBillingPage />) },
            { path: "billing/:id", element: withSuspense(<BrandBillingDetailPage />) },
          ],
        },
        {
          path: "admin",
          element: <RouteGuard role="admin" />,
          children: [
            { index: true, element: withSuspense(<AdminOverviewPage />) },
            { path: "creators", element: withSuspense(<AdminCreatorsPage />) },
            { path: "creators/:id", element: withSuspense(<AdminCreatorDetailPage />) },
            { path: "brands", element: withSuspense(<AdminBrandsPage />) },
            { path: "inquiries", element: withSuspense(<AdminInquiriesPage />) },
            { path: "inquiries/:id", element: withSuspense(<AdminInquiryDetailPage />) },
            { path: "campaigns", element: withSuspense(<AdminCampaignsPage />) },
            { path: "campaigns/new", element: withSuspense(<AdminCampaignNewPage />) },
            { path: "campaigns/:id", element: withSuspense(<AdminCampaignDetailPage />) },
            { path: "campaigns/:id/edit", element: withSuspense(<AdminCampaignEditPage />) },
            { path: "submissions", element: withSuspense(<AdminSubmissionsPage />) },
            { path: "social-metrics", element: withSuspense(<AdminSocialMetricsPage />) },
            { path: "referrals", element: withSuspense(<AdminReferralsPage />) },
            { path: "payouts", element: withSuspense(<AdminPayoutsPage />) },
            { path: "audit-log", element: withSuspense(<AdminAuditLogPage />) },
            { path: "account", element: withSuspense(<AdminAccountPage />) },
            { path: "billing", element: withSuspense(<AdminBillingPage />) },
            { path: "billing/new", element: withSuspense(<AdminBillingNewPage />) },
            { path: "billing/:id", element: withSuspense(<AdminBillingDetailPage />) },
          ],
        },
        { path: "*", element: withSuspense(<PortalNotFoundPage />) },
      ],
    },
  ],
  // Matches Vite's `base` so routing still works when the app is served from
  // a GitHub Pages project subpath (e.g. /creator-league/) instead of "/".
  { basename: import.meta.env.BASE_URL },
);
