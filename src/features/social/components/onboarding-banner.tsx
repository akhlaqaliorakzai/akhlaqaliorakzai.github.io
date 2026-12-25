import { AlertTriangle } from "lucide-react";
import type { CreatorProfileDetail } from "@/types/social";

interface OnboardingBannerProps {
  profile: CreatorProfileDetail;
}

/**
 * Shown only for a Creator who registered via Google (see
 * docs/SOCIAL_AUTH_AND_ANALYTICS.md) and hasn't yet filled in what
 * email/password registration already requires up front: country/region
 * and an X profile link. Not just a prompt: `RouteGuard` actively redirects
 * every other `/app/creator/*` page back to this one until it's complete,
 * so this banner is the only screen an incomplete account can reach.
 */
export function OnboardingBanner({ profile }: OnboardingBannerProps) {
  const missing: string[] = [];
  if (!profile.countryRegion) missing.push("country/region");
  if (!profile.socialAccounts.some((a) => a.platform === "X")) missing.push("X profile URL");

  if (missing.length === 0) return null;

  return (
    <div className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning/10 p-4">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" />
      <div className="text-sm">
        <p className="font-medium text-foreground">Finish setting up your profile</p>
        <p className="mt-1 text-muted-foreground">
          Add your {missing.join(" and ")} below. The rest of your portal unlocks once this
          required information is on file.
        </p>
      </div>
    </div>
  );
}
