import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { PortalNavList } from "@/components/navigation/portal-nav-list";
import { AccountMenu } from "@/components/shared/account-menu";
import { BrandMark } from "@/components/shared/brand-mark";
import { ROUTES } from "@/constants/routes";
import type { Role } from "@/types";
import { cn } from "@/utils/cn";

const ROLE_LABEL: Record<Role, string> = {
  creator: "Creator portal",
  brand: "Brand portal",
  admin: "Admin portal",
};

interface PortalMobileDrawerProps {
  role: Role;
  open: boolean;
  onClose: () => void;
}

/**
 * Mobile/tablet equivalent of `PortalSidebar` (`< lg`), sharing the same
 * `PortalNavList`/`AccountMenu` so there's one implementation of "what the
 * nav looks like," not a second hand-maintained copy. Built on Radix's
 * `Dialog` primitive — the same one the public site's `MobileNav` uses —
 * which gets two requirements for free, not reimplemented here:
 * Escape-to-close (Radix's default `Dialog` behavior) and background-scroll
 * lock while open (Radix applies this internally whenever its `Root` is
 * open, same as every other Dialog-based modal already in this app).
 * Closes itself after any nav item is clicked via `PortalNavList`'s
 * `onNavigate` callback.
 */
export function PortalMobileDrawer({ role, open, onClose }: PortalMobileDrawerProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm data-[state=open]:animate-fade-in lg:hidden" />
        <DialogPrimitive.Content
          className={cn(
            "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-border-subtle bg-surface-elevated shadow-2xl lg:hidden",
            "data-[state=open]:animate-fade-up",
          )}
          aria-label={`${ROLE_LABEL[role]} navigation`}
        >
          <div className="flex shrink-0 items-center justify-between p-5 pb-4">
            <Link to={ROUTES.home} className="flex cursor-pointer items-center gap-2 text-base font-semibold tracking-tight" onClick={onClose}>
              <BrandMark />
            </Link>
            <DialogPrimitive.Close className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="h-4 w-4" />
              <span className="sr-only">Close menu</span>
            </DialogPrimitive.Close>
          </div>
          <DialogPrimitive.Title className="sr-only">{ROLE_LABEL[role]} navigation</DialogPrimitive.Title>

          <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto px-5">
            <PortalNavList role={role} onNavigate={onClose} />
          </div>

          <div className="shrink-0 border-t border-border-subtle p-3">
            <AccountMenu />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
