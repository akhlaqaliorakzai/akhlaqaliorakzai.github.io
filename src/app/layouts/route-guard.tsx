import { Navigate, Outlet } from "react-router-dom";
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
 * `docs/SECURITY_AND_PRIVACY.md`. Once a real backend exists, every
 * underlying API call must independently re-check role/ownership; this
 * guard only prevents the *UI* from rendering a screen the current mock
 * session shouldn't see.
 */
export function RouteGuard({ role }: { role: Role }) {
  const { session } = useAuth();

  if (session?.role !== role) {
    return <Navigate to={APP_ROUTES.unauthorized} replace />;
  }

  return <Outlet />;
}
