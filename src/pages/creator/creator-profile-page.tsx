import { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageLoader } from "@/components/shared/page-loader";
import { Card } from "@/components/ui/card";
import { creatorProfileService } from "@/services/creator-profile.service";
import { CAMPAIGN_PLATFORM_OPTIONS } from "@/constants/campaign-platforms";
import { ProfileEditForm } from "@/features/social/components/profile-edit-form";
import { OnboardingBanner } from "@/features/social/components/onboarding-banner";
import { ProfileCompletenessMeter } from "@/features/social/components/profile-completeness-meter";
import { ProfileVisibilityCard } from "@/features/social/components/profile-visibility-card";
import { SocialAccountCard } from "@/features/social/components/social-account-card";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import type { CreatorProfileDetail, CreatorSocialAccount } from "@/types/social";

export default function CreatorProfilePage() {
  const [profile, setProfile] = useState<CreatorProfileDetail | null>(null);
  const [completeness, setCompleteness] = useState(0);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    creatorProfileService
      .getMe()
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setProfile(res.profile);
        setCompleteness(res.profileCompleteness);
        setHasError(false);
        hasLoadedOnceRef.current = true;
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
  }, []);

  if (hasError && !profile) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load your profile"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (!profile) return <PageLoader />;

  function handleProfileSaved(updated: CreatorProfileDetail, nextCompleteness?: number) {
    setProfile(updated);
    if (nextCompleteness !== undefined) setCompleteness(nextCompleteness);
  }

  function upsertAccountInState(account: CreatorSocialAccount) {
    setProfile((prev) => {
      if (!prev) return prev;
      const others = prev.socialAccounts.filter((a) => a.platform !== account.platform);
      return { ...prev, socialAccounts: [...others, account] };
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Profile &amp; connected accounts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your profile details and the social links you're submitting statistics for.
        </p>
      </div>

      <OnboardingBanner profile={profile} />

      <div className="grid gap-4 md:grid-cols-2">
        <ProfileCompletenessMeter value={completeness} />
        <ProfileVisibilityCard />
      </div>

      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Profile details</h2>
        <div className="mt-4">
          <ProfileEditForm profile={profile} onSaved={handleProfileSaved} />
        </div>
      </Card>

      <div>
        <h2 className="text-lg font-semibold">Social accounts</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          X is required. Add any of the others you're active on. Statistics are self-reported and
          reviewed by an admin — except YouTube, where you can sync real public channel stats
          directly (see below). Other platforms stay manual for now.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {CAMPAIGN_PLATFORM_OPTIONS.map((platform) => (
          <SocialAccountCard
            key={platform}
            platform={platform}
            account={profile.socialAccounts.find((a) => a.platform === platform)}
            isRequired={platform === "X"}
            onAccountChange={upsertAccountInState}
          />
        ))}
      </div>

      <Card className="max-w-xl p-5 sm:p-6">
        <ChangePasswordForm />
      </Card>
    </div>
  );
}
