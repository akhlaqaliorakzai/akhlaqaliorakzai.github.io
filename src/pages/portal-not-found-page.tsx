import { Link } from "react-router-dom";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/app/providers/auth-provider";
import { PORTAL_ROOT } from "@/constants/app-navigation";
import { ROUTES } from "@/constants/routes";

/**
 * Catch-all for unmatched paths under `/app/*` (e.g. a typo'd or stale URL
 * like `/app/admin/old-section`). Without this, an unmatched `/app/*` path
 * falls through to the top-level `*` route and renders the public site's
 * `NotFoundPage` inside `RootLayout` instead of staying in the portal shell
 * — jarring, since the sidebar/topbar would disappear for what's still
 * conceptually a portal navigation mistake.
 */
export default function PortalNotFoundPage() {
  const { session } = useAuth();

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-elevated text-muted-foreground">
        <SearchX className="h-5 w-5" />
      </span>
      <h1 className="text-xl font-semibold tracking-tight">This portal page doesn't exist</h1>
      <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
        Double-check the link, or head back to your overview.
      </p>
      <Button asChild>
        <Link to={session ? PORTAL_ROOT[session.role] : ROUTES.login}>
          {session ? "Back to your portal" : "Go to login"}
        </Link>
      </Button>
    </div>
  );
}
