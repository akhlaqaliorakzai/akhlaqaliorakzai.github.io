import { ChevronsUpDown, LogOut, UserCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EntityAvatar } from "@/components/shared/entity-avatar";
import { useAuth } from "@/app/providers/auth-provider";
import { PORTAL_ACCOUNT_ROUTE } from "@/constants/app-navigation";
import type { Role } from "@/types";
import { cn } from "@/utils/cn";

const ACCOUNT_LABEL: Record<Role, string> = {
  creator: "View profile",
  brand: "View profile",
  admin: "Account settings",
};

/** Shown on the permanently-visible trigger when there's no profile name to show (Admin never has one) — a role label, never the raw email, which only ever appears inside the opened menu. */
const ROLE_DISPLAY_FALLBACK: Record<Role, string> = {
  creator: "Creator account",
  brand: "Brand account",
  admin: "Admin account",
};

interface AccountMenuProps {
  /** Compact trigger (avatar only, for a cramped header) vs. the full name+chevron row used in the sidebar/drawer. */
  variant?: "full" | "compact";
  className?: string;
}

/**
 * Shared identity + account-actions entry point for every portal — the one
 * place a user's email is shown in the authenticated shell (never
 * permanently in the sidebar/header itself, per the "don't permanently
 * expose email" requirement). Used identically by the desktop sidebar and
 * the mobile drawer; nothing here is layout-specific.
 */
export function AccountMenu({ variant = "full", className }: AccountMenuProps) {
  const { session, logout } = useAuth();
  const navigate = useNavigate();

  if (!session) return null;

  const displayName = session.name ?? ROLE_DISPLAY_FALLBACK[session.role];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex w-full cursor-pointer items-center gap-2.5 rounded-lg p-2 text-left transition-colors hover:bg-surface-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            className,
          )}
          aria-label="Account menu"
        >
          <EntityAvatar name={displayName} size="sm" />
          {variant === "full" && (
            <>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{displayName}</span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="font-medium text-foreground">{displayName}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">{session.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate(PORTAL_ACCOUNT_ROUTE[session.role])}>
          <UserCircle className="h-4 w-4" />
          {ACCOUNT_LABEL[session.role]}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void logout()} className="text-destructive focus:text-destructive">
          <LogOut className="h-4 w-4" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
