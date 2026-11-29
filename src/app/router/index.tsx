import { createBrowserRouter } from "react-router-dom";
import { lazy, Suspense } from "react";
import { RootLayout } from "@/app/layouts/root-layout";
import { ROUTES } from "@/constants/routes";
import { PageLoader } from "@/components/shared/page-loader";

const HomePage = lazy(() => import("@/pages/home-page"));
const ProjectsPage = lazy(() => import("@/pages/projects-page"));
const ProjectDetailsPage = lazy(() => import("@/pages/project-details-page"));
const CreatorsPage = lazy(() => import("@/pages/creators-page"));
const CreatorDetailsPage = lazy(() => import("@/pages/creator-details-page"));
const TrackingPage = lazy(() => import("@/pages/tracking-page"));
const StartCampaignPage = lazy(() => import("@/pages/start-campaign-page"));
const NotFoundPage = lazy(() => import("@/pages/not-found-page"));

function withSuspense(element: React.ReactNode) {
  return <Suspense fallback={<PageLoader />}>{element}</Suspense>;
}

export const router = createBrowserRouter(
  [
    {
      element: <RootLayout />,
      children: [
        { path: ROUTES.home, element: withSuspense(<HomePage />) },
        { path: ROUTES.projects, element: withSuspense(<ProjectsPage />) },
        { path: "/projects/:slug", element: withSuspense(<ProjectDetailsPage />) },
        { path: ROUTES.creators, element: withSuspense(<CreatorsPage />) },
        { path: "/creators/:slug", element: withSuspense(<CreatorDetailsPage />) },
        { path: ROUTES.tracking, element: withSuspense(<TrackingPage />) },
        { path: ROUTES.startCampaign, element: withSuspense(<StartCampaignPage />) },
        { path: "*", element: withSuspense(<NotFoundPage />) },
      ],
    },
  ],
  // Matches Vite's `base` so routing still works when the app is served from
  // a GitHub Pages project subpath (e.g. /creator-league/) instead of "/".
  { basename: import.meta.env.BASE_URL },
);
