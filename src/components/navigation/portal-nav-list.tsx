import { NavLink } from "react-router-dom";
import { PORTAL_NAV_GROUPS } from "@/constants/app-navigation";
import type { Role } from "@/types";
import { cn } from "@/utils/cn";

interface PortalNavListProps {
  role: Role;
  /** Called after a nav item is clicked — the mobile drawer uses this to close itself; the desktop sidebar leaves it unset. */
  onNavigate?: () => void;
}

/**
 * Renders one role's full grouped navigation — shared verbatim between the
 * desktop sidebar and the mobile drawer so there is exactly one
 * implementation of "what links exist and how the active one is
 * highlighted," not two copies that can drift apart.
 *
 * Active-route highlighting: `NavLink`'s own `isActive` already does prefix
 * matching for every item except the root "Overview" item (`end` is only
 * set there), so a nested route like `/app/admin/campaigns/:id/edit`
 * correctly keeps "Campaigns" highlighted — this matches React Router's own
 * current-location resolution, so it's also correct immediately after a
 * refresh or a direct URL navigation, not just client-side route changes.
 */
export function PortalNavList({ role, onNavigate }: PortalNavListProps) {
  const groups = PORTAL_NAV_GROUPS[role];

  return (
    <nav className="flex flex-col gap-5" aria-label={`${role} navigation`}>
      {groups.map((group, groupIndex) => (
        <div key={group.label ?? "overview"} className="flex flex-col gap-1">
          {group.label && (
            <span className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {group.label}
            </span>
          )}
          {group.items.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={groupIndex === 0}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-surface-elevated text-foreground"
                    : "text-muted-foreground hover:bg-surface-elevated/60 hover:text-foreground",
                )
              }
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}
