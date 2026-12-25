import { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageLoader } from "@/components/shared/page-loader";
import { Card } from "@/components/ui/card";
import { BrandProfileForm } from "@/features/brand/components/brand-profile-form";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { brandProfileService, type BrandProfile } from "@/services/brand-profile.service";

export default function BrandProfilePage() {
  const [profile, setProfile] = useState<BrandProfile | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    brandProfileService
      .getMe()
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setProfile(res);
        setHasError(false);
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

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your company and contact details, shown to Creator League's team and reflected on any
          campaigns you create.
        </p>
      </div>

      <Card className="max-w-xl p-5 sm:p-6">
        <BrandProfileForm profile={profile} onSaved={setProfile} />
      </Card>

      <Card className="max-w-xl p-5 sm:p-6">
        <ChangePasswordForm />
      </Card>
    </div>
  );
}
