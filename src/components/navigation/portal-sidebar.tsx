import { Link } from "react-router-dom";
import { PortalNavList } from "@/components/navigation/portal-nav-list";
import { AccountMenu } from "@/components/shared/account-menu";
import { ROUTES } from "@/constants/routes";
import { BrandMark } from "@/components/shared/brand-mark";
import type { Role } from "@/types";

const ROLE_LABEL: Record<Role, string> = {
  creator: "Creator portal",
  brand: "Brand portal",
  admin: "Admin portal",
};

/**
 * Desktop sidebar (`lg:` and up — the mobile equivalent is
 * `PortalMobileDrawer`, sharing this same nav data/markup via
 * `PortalNavList`/`AccountMenu`). Deliberately *not* `position: fixed`: the
 * parent (`AppLayout`) is a non-scrolling `h-dvh` flex row, and this is one
 * of its two flex children (`main` being the other) — each independently
 * scrolls via its own `overflow-y-auto`. That achieves the same "sidebar
 * never moves" result as `position: fixed` would, without the usual
 * fixed-positioning footguns (manually reserving margin on the content
 * column, z-index stacking against the main content's own fixed/sticky
 * children, resizing math) — see docs note in AppLayout for the full
 * rationale this project settled on.
 *
 * Three fixed regions, only the middle one scrolls:
 * header/logo (shrink-0) -> nav (flex-1, overflow-y-auto) -> account (shrink-0).
 */
export function PortalSidebar({ role }: { role: Role }) {
  return (
    <aside className="hidden h-dvh w-64 shrink-0 flex-col border-r border-border-subtle bg-surface/40 lg:flex">
      <div className="shrink-0 p-5 pb-4">
        <Link to={ROUTES.home} className="flex cursor-pointer items-center gap-2 text-base font-semibold tracking-tight">
          <BrandMark />
        </Link>
        <span className="mt-4 block px-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {ROLE_LABEL[role]}
        </span>
      </div>

      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto px-5">
        <PortalNavList role={role} />
      </div>

      <div className="shrink-0 border-t border-border-subtle p-3">
        <AccountMenu />
      </div>
    </aside>
  );
}
