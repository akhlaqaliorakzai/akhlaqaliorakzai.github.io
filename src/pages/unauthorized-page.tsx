import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/app/providers/auth-provider";
import { PORTAL_ROOT } from "@/constants/app-navigation";
import { ROUTES } from "@/constants/routes";

export default function UnauthorizedPage() {
  const { session } = useAuth();

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/15 text-red-700 dark:text-red-300">
        <ShieldAlert className="h-5 w-5" />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight">You don't have access to this area</h1>
      <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
        {session
          ? `Your current preview session is "${session.role}", which doesn't include this area.`
          : "You need to be signed in to view this page."}
      </p>
      <Button asChild>
        <Link to={session ? PORTAL_ROOT[session.role] : ROUTES.login}>
          {session ? "Back to your portal" : "Go to login"}
        </Link>
      </Button>
    </div>
  );
}
