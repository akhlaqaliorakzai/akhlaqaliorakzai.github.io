import { useState } from "react";
import { Menu } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Container } from "@/components/shared/container";
import { Button } from "@/components/ui/button";
import { NAV_ITEMS, type NavItem, type NavTarget } from "@/constants/navigation";
import { ROUTES } from "@/constants/routes";
import { HOME_SECTIONS } from "@/constants/sections";
import { PORTAL_ROOT } from "@/constants/app-navigation";
import { useSectionNav } from "@/hooks/use-section-nav";
import { useActiveSection } from "@/hooks/use-active-section";
import { useAuth } from "@/app/providers/auth-provider";
import { cn } from "@/utils/cn";
import { MobileNav } from "@/components/navigation/mobile-nav";
import { NavAction } from "@/components/navigation/nav-action";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { BrandMark } from "@/components/shared/brand-mark";

function isItemActive(item: NavItem, pathname: string, activeSectionId: string | null): boolean {
  if (item.target.type === "route") {
    return pathname === item.target.path;
  }

  if (pathname !== ROUTES.home) return false;

  if (item.target.type === "home-top") {
    return activeSectionId === null || activeSectionId === HOME_SECTIONS.hero;
  }

  return activeSectionId === item.target.sectionId;
}

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigateToTarget = useSectionNav();
  const activeSectionId = useActiveSection(location.pathname === ROUTES.home);
  const { session } = useAuth();

  // Signed-in visitors get a direct link back to their own portal instead
  // of a redundant Sign In action — session.role always comes from the
  // backend (see auth-provider.tsx), never anything client-set.
  const authTarget: Extract<NavTarget, { type: "route" }> = session
    ? { type: "route", path: PORTAL_ROOT[session.role] }
    : { type: "route", path: ROUTES.login };
  const authLabel = session ? "Dashboard" : "Sign In";

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-background/80 backdrop-blur-lg">
      <Container className="flex h-16 items-center justify-between">
        <button
          type="button"
          onClick={() => navigateToTarget({ type: "home-top" })}
          className="flex cursor-pointer items-center gap-2 rounded-md text-base font-semibold tracking-tight"
          aria-label="Creator League — go to homepage"
        >
          <BrandMark />
        </button>

        <nav className="hidden items-center gap-1 xl:flex" aria-label="Primary">
          {NAV_ITEMS.filter((item) => !item.emphasize).map((item) => {
            const active = isItemActive(item, location.pathname, activeSectionId);
            return (
              <NavAction
                key={item.label}
                target={item.target}
                ariaCurrent={active ? "page" : undefined}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
                  active
                    ? "text-foreground bg-surface-elevated"
                    : "text-muted-foreground hover:text-foreground hover:bg-surface-elevated/60",
                )}
              >
                {item.label}
              </NavAction>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 xl:flex">
          <ThemeToggle />
          <Button variant="outline" asChild>
            <Link to={authTarget.path}>{authLabel}</Link>
          </Button>
          {NAV_ITEMS.filter((item) => item.emphasize).map((item) =>
            item.target.type === "route" ? (
              <Button key={item.label} asChild>
                <Link to={item.target.path}>{item.label}</Link>
              </Button>
            ) : (
              <Button key={item.label} onClick={() => navigateToTarget(item.target)}>
                {item.label}
              </Button>
            ),
          )}
        </div>

        <div className="flex items-center gap-2 xl:hidden">
          <ThemeToggle />
          <button
            type="button"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-border text-foreground"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </Container>

      <MobileNav
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        isItemActive={(item) => isItemActive(item, location.pathname, activeSectionId)}
        authAction={{ label: authLabel, target: authTarget }}
      />
    </header>
  );
}
