import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/app/providers/auth-provider";
import { APP_ROUTES } from "@/constants/app-routes";
import type { Role } from "@/types";

/**
 * Pathless layout route guarding one role branch under `/app` (e.g.
 * `/app/brand/*`). `AppLayout` already guarantees *a* session exists before
 * this renders — this only checks that the session's role matches the
 * branch being entered, and sends mismatches to the unauthorized page
 * instead of silently redirecting, so a brand hitting `/app/admin/*`
 * explicitly sees why they were stopped.
 *
 * This is a client-side convenience, not a security boundary — see
 * `docs/SECURITY_AND_PRIVACY.md`. Every underlying API call independently
 * re-checks role/ownership; this guard only prevents the *UI* from
 * rendering a screen the current session shouldn't see.
 */
export function RouteGuard({ role }: { role: Role }) {
  const { session } = useAuth();
  const location = useLocation();

  if (session?.role !== role) {
    return <Navigate to={APP_ROUTES.unauthorized} replace />;
  }

  // A creator who registered via Google (see docs/SOCIAL_AUTH_AND_ANALYTICS.md)
  // may not have the country/region + X profile that email/password
  // registration already requires up front. Until that's filled in, every
  // other /app/creator/* route redirects to the profile page — the
  // profile page itself is explicitly exempted so there's always a way to
  // finish it. `onboardingComplete` is `null` for brand/admin, so this
  // never affects them.
  if (
    role === "creator" &&
    session.onboardingComplete === false &&
    location.pathname !== APP_ROUTES.creator.profile
  ) {
    return <Navigate to={APP_ROUTES.creator.profile} replace />;
  }

  return <Outlet />;
}
