import { useEffect, useState } from "react";
import { PageLoader } from "@/components/shared/page-loader";
import { Card } from "@/components/ui/card";
import { creatorProfileService } from "@/services/creator-profile.service";
import { CAMPAIGN_PLATFORM_OPTIONS } from "@/constants/campaign-platforms";
import { ProfileEditForm } from "@/features/social/components/profile-edit-form";
import { OnboardingBanner } from "@/features/social/components/onboarding-banner";
import { SocialAccountCard } from "@/features/social/components/social-account-card";
import type { CreatorProfileDetail, CreatorSocialAccount } from "@/types/social";

export default function CreatorProfilePage() {
  const [profile, setProfile] = useState<CreatorProfileDetail | null>(null);

  useEffect(() => {
    creatorProfileService.getMe().then((res) => setProfile(res.profile));
  }, []);

  if (!profile) return <PageLoader />;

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

      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Profile details</h2>
        <div className="mt-4">
          <ProfileEditForm profile={profile} onSaved={setProfile} />
        </div>
      </Card>

      <div>
        <h2 className="text-lg font-semibold">Social accounts</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          X is required. Add any of the others you're active on — statistics are self-reported and
          reviewed by an admin, never fetched automatically (see docs/SOCIAL_AUTH_AND_ANALYTICS.md
          for why).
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
    </div>
  );
}
