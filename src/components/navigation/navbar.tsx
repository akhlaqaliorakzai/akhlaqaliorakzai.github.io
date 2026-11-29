import { useState } from "react";
import { Menu, Sparkles } from "lucide-react";
import { useLocation } from "react-router-dom";
import { Container } from "@/components/shared/container";
import { Button } from "@/components/ui/button";
import { NAV_ITEMS, type NavItem } from "@/constants/navigation";
import { ROUTES } from "@/constants/routes";
import { HOME_SECTIONS } from "@/constants/sections";
import { useSectionNav } from "@/hooks/use-section-nav";
import { useActiveSection } from "@/hooks/use-active-section";
import { cn } from "@/utils/cn";
import { MobileNav } from "@/components/navigation/mobile-nav";
import { ThemeToggle } from "@/components/shared/theme-toggle";

function isItemActive(item: NavItem, pathname: string, activeSectionId: string | null): boolean {
  if (item.target.type === "route") {
    if (item.target.path === ROUTES.projects) return pathname.startsWith(ROUTES.projects);
    if (item.target.path === ROUTES.creators) return pathname.startsWith(ROUTES.creators);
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

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-background/80 backdrop-blur-lg">
      <Container className="flex h-16 items-center justify-between">
        <button
          type="button"
          onClick={() => navigateToTarget({ type: "home-top" })}
          className="flex cursor-pointer items-center gap-2 rounded-md text-base font-semibold tracking-tight"
          aria-label="Creator League — go to homepage"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-accent-violet to-accent-fuchsia">
            <Sparkles className="h-4 w-4 text-white" />
          </span>
          Creator League
        </button>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV_ITEMS.filter((item) => !item.emphasize).map((item) => {
            const active = isItemActive(item, location.pathname, activeSectionId);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => navigateToTarget(item.target)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
                  active
                    ? "text-foreground bg-surface-elevated"
                    : "text-muted-foreground hover:text-foreground hover:bg-surface-elevated/60",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <ThemeToggle />
          {NAV_ITEMS.filter((item) => item.emphasize).map((item) => (
            <Button key={item.label} onClick={() => navigateToTarget(item.target)}>
              {item.label}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle />
          <button
            type="button"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-border text-foreground"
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
        onNavigate={navigateToTarget}
        isItemActive={(item) => isItemActive(item, location.pathname, activeSectionId)}
      />
    </header>
  );
}
