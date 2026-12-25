import { useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { Menu } from "lucide-react";
import { Toaster } from "sonner";
import { PageLoader } from "@/components/shared/page-loader";
import { PortalSidebar } from "@/components/navigation/portal-sidebar";
import { PortalMobileDrawer } from "@/components/navigation/portal-mobile-drawer";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { ErrorBoundary } from "@/components/shared/error-boundary";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { useAuth } from "@/app/providers/auth-provider";
import { useTheme } from "@/app/providers/theme-provider";
import { ROUTES } from "@/constants/routes";
import { useDocumentMeta } from "@/hooks/use-document-meta";

/**
 * Shell for every `/app/*` route. Requires a real, backend-verified session
 * to exist — which specific role is allowed past this point is enforced one
 * level deeper by `RouteGuard` on each role branch (`creator` / `brand` /
 * `admin`).
 *
 * Layout: a non-scrolling `h-dvh` flex row with exactly two independently-
 * scrolling regions — `PortalSidebar`'s own nav list, and this layout's
 * `<main>` — instead of the whole document scrolling as one. See
 * `PortalSidebar`'s own comment for why that's done via flex + `overflow-y-
 * auto` on each region rather than `position: fixed`.
 */
export function AppLayout() {
  const { session, isLoading } = useAuth();
  const { theme } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // One blanket entry for the whole authenticated tree (every /app/*
  // sub-route), rather than editing all 28 individual portal pages — this
  // area is entirely auth-gated and was never in scope for per-page public
  // SEO treatment; it only needs to stay out of search results.
  useDocumentMeta({
    title: "Creator League — Portal",
    description: "Sign in to manage campaigns, creators, and payments on Creator League.",
    robots: "noindex, nofollow",
  });

  if (isLoading) return <PageLoader />;
  if (!session) return <Navigate to={ROUTES.login} replace />;

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <PortalSidebar role={session.role} />
      <PortalMobileDrawer role={session.role} open={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border-subtle px-4 py-3 sm:px-6">
          <button
            type="button"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-border text-foreground lg:hidden"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileNavOpen}
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          <div className="ml-auto flex shrink-0 items-center gap-3">
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>

        <main className="thin-scrollbar min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      <Toaster
        theme={theme}
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast: "!bg-surface-elevated !border !border-border !text-foreground",
          },
        }}
      />
    </div>
  );
}
