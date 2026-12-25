import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { NAV_ITEMS, type NavItem, type NavTarget } from "@/constants/navigation";
import { NavAction } from "@/components/navigation/nav-action";
import { cn } from "@/utils/cn";

interface MobileNavProps {
  open: boolean;
  onClose: () => void;
  isItemActive: (item: NavItem) => boolean;
  /** "Sign In" (or "Dashboard" once authenticated) — kept separate from NAV_ITEMS since it depends on session state, not a fixed route/section. */
  authAction: { label: string; target: NavTarget };
}

export function MobileNav({ open, onClose, isItemActive, authAction }: MobileNavProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm data-[state=open]:animate-fade-in xl:hidden" />
        <DialogPrimitive.Content
          className={cn(
            "fixed inset-x-3 top-3 z-50 flex max-h-[calc(100dvh-1.5rem)] flex-col rounded-xl border border-border bg-surface-elevated p-4 shadow-2xl xl:hidden",
            "data-[state=open]:animate-fade-up",
          )}
          aria-label="Mobile navigation"
        >
          <div className="flex shrink-0 items-center justify-between px-1 pb-3">
            <DialogPrimitive.Title className="text-sm font-semibold text-muted-foreground">
              Menu
            </DialogPrimitive.Title>
            <DialogPrimitive.Close className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="h-4 w-4" />
              <span className="sr-only">Close menu</span>
            </DialogPrimitive.Close>
          </div>

          <nav className="thin-scrollbar flex flex-col gap-1 overflow-y-auto" aria-label="Mobile primary">
            {NAV_ITEMS.map((item) => {
              const active = isItemActive(item);
              return (
                <NavAction
                  key={item.label}
                  target={item.target}
                  onAfterNavigate={onClose}
                  ariaCurrent={active ? "page" : undefined}
                  className={cn(
                    "w-full cursor-pointer rounded-xl px-4 py-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                    item.emphasize
                      ? "mt-2 bg-gradient-to-r from-accent-violet to-accent-fuchsia text-white"
                      : active
                        ? "bg-surface text-foreground"
                        : "text-muted-foreground hover:bg-surface hover:text-foreground",
                  )}
                >
                  {item.label}
                </NavAction>
              );
            })}
            <NavAction
              target={authAction.target}
              onAfterNavigate={onClose}
              className="mt-2 w-full cursor-pointer rounded-xl border border-border px-4 py-3 text-left text-sm font-medium text-foreground transition-colors hover:bg-surface"
            >
              {authAction.label}
            </NavAction>
          </nav>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
