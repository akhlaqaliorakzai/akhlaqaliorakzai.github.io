import { NavLink, Navigate, Outlet } from "react-router-dom";
import { LogOut } from "lucide-react";
import { PageLoader } from "@/components/shared/page-loader";
import { PortalSidebar } from "@/components/navigation/portal-sidebar";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/app/providers/auth-provider";
import { PORTAL_NAV_ITEMS } from "@/constants/app-navigation";
import { ROUTES } from "@/constants/routes";
import { cn } from "@/utils/cn";

/**
 * Shell for every `/app/*` route. Requires a real, backend-verified session
 * to exist — which specific role is allowed past this point is enforced one
 * level deeper by `RouteGuard` on each role branch (`creator` / `brand` /
 * `admin`).
 */
export function AppLayout() {
  const { session, isLoading, logout } = useAuth();

  if (isLoading) return <PageLoader />;
  if (!session) return <Navigate to={ROUTES.login} replace />;

  const items = PORTAL_NAV_ITEMS[session.role];

  return (
    <div className="flex min-h-dvh bg-background">
      <PortalSidebar role={session.role} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-border-subtle px-4 py-3 sm:px-6">
          <nav
            className="no-scrollbar -mx-1 flex flex-1 gap-1 overflow-x-auto px-1 lg:hidden"
            aria-label={`${session.role} navigation`}
          >
            {items.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === items[0]?.path}
                className={({ isActive }) =>
                  cn(
                    "flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    isActive
                      ? "border-transparent bg-surface-elevated text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )
                }
              >
                <item.icon className="h-3.5 w-3.5" />
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {session.email}
            </span>
            <ThemeToggle />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void logout()}
              className="text-muted-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log out
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
