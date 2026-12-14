import { Button } from "@/components/ui/button";

interface XSignInButtonProps {
  reason?: string;
}

/**
 * Always disabled in this phase — X sign-in was researched and found to
 * require a billable X API call (see docs/SOCIAL_AUTH_AND_ANALYTICS.md)
 * with no free tier, so it was never implemented. This renders a real,
 * clearly-labelled disabled state instead of a fake/broken button.
 */
export function XSignInButton({ reason }: XSignInButtonProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Button type="button" variant="outline" size="lg" disabled className="w-full">
        Continue with X — temporarily unavailable
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {reason ?? "X sign-in isn't available yet."}
      </p>
    </div>
  );
}
