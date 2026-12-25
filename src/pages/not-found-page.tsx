import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { useDocumentMeta } from "@/hooks/use-document-meta";

export default function NotFoundPage() {
  useDocumentMeta({
    title: "Page not found — Creator League",
    description: "The page you're looking for doesn't exist or may have moved.",
    robots: "noindex, nofollow",
  });

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="text-sm font-medium uppercase tracking-wider text-accent-violet">
        404
      </span>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        This page didn't make the league.
      </h1>
      <p className="max-w-md text-muted-foreground">
        The page you're looking for doesn't exist or may have moved. Let's get you back on track.
      </p>
      <Button asChild className="mt-2">
        <Link to={ROUTES.home}>Back to homepage</Link>
      </Button>
    </div>
  );
}
