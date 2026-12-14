import { Link, NavLink } from "react-router-dom";
import { PORTAL_NAV_ITEMS } from "@/constants/app-navigation";
import { ROUTES } from "@/constants/routes";
import { BrandMark } from "@/components/shared/brand-mark";
import type { Role } from "@/types";
import { cn } from "@/utils/cn";

const ROLE_LABEL: Record<Role, string> = {
  creator: "Creator portal",
  brand: "Brand portal",
  admin: "Admin portal",
};

export function PortalSidebar({ role }: { role: Role }) {
  const items = PORTAL_NAV_ITEMS[role];

  return (
    <aside className="hidden w-64 shrink-0 flex-col gap-6 border-r border-border-subtle bg-surface/40 p-5 lg:flex">
      <Link
        to={ROUTES.home}
        className="flex cursor-pointer items-center gap-2 text-base font-semibold tracking-tight"
      >
        <BrandMark />
      </Link>

      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {ROLE_LABEL[role]}
        </span>

        <nav className="mt-3 flex flex-col gap-1" aria-label={ROLE_LABEL[role]}>
          {items.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === items[0]?.path}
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
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </aside>
  );
}
