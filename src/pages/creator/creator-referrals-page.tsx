import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Briefcase, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageLoader } from "@/components/shared/page-loader";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { creatorFinanceService } from "@/services/creator-finance.service";
import { ReferralStatusBadge } from "@/features/finance/components/referral-status-badge";
import { ReferralCodeCard } from "@/features/finance/components/referral-code-card";
import { RedeemReferralForm } from "@/features/finance/components/redeem-referral-form";
import { formatDate } from "@/utils/format";
import type { OwnReferralInfo } from "@/types/finance";

export default function CreatorReferralsPage() {
  const [info, setInfo] = useState<OwnReferralInfo | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  function refresh(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    creatorFinanceService
      .getReferralInfo()
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setInfo(res);
        setHasError(false);
        hasLoadedOnceRef.current = true;
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        // A re-fetch after an already-successful load (e.g. right after
        // redeeming a code) failing shouldn't nuke the page the creator can
        // already see — only the very first load ever failing earns the
        // full error state below.
        if (hasLoadedOnceRef.current) {
          toast.error("Couldn't refresh your referral info", { description: "Showing what was last loaded." });
        } else {
          setHasError(true);
        }
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    refresh(false);
  }, []);

  if (hasError && !info) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load your referrals"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => refresh(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (!info) return <PageLoader />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Referrals</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Who you've referred and who referred you. Commission amounts aren't calculated yet —
          this page only tracks the relationship itself.
        </p>
      </div>

      <ReferralCodeCard code={info.referralCode} />

      {info.referredBy ? (
        <Card className="flex flex-col gap-2 p-5">
          <h2 className="text-lg font-semibold">You were referred by</h2>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">{info.referredBy.referrer.displayName}</p>
              <p className="text-xs text-muted-foreground">{formatDate(info.referredBy.createdAt)}</p>
            </div>
            <ReferralStatusBadge status={info.referredBy.status} />
          </div>
        </Card>
      ) : (
        <RedeemReferralForm onRedeemed={refresh} />
      )}

      <div>
        <h2 className="text-lg font-semibold">Creators you've referred</h2>
        {info.referralsMade.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              icon={Share2}
              title="No referrals yet"
              description="Share your referral code above — once someone enters it, they'll show up here."
            />
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            {info.referralsMade.map((referral) => (
              <Card key={referral.id} className="flex items-center justify-between p-4">
                <div>
                  <p className="font-medium">{referral.referred.displayName}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(referral.createdAt)}</p>
                </div>
                <ReferralStatusBadge status={referral.status} />
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="text-lg font-semibold">Brands you've referred</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Set by an Admin when a brand you referred is invited — distinct from the creator
          referrals above. No commission or reward amount is calculated here either.
        </p>
        {info.brandReferrals.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              icon={Briefcase}
              title="No brand referrals yet"
              description="If an Admin credits you for referring a brand, it will show up here once that brand is invited."
            />
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            {info.brandReferrals.map((brand) => (
              <Card key={brand.id} className="flex items-center justify-between p-4">
                <div>
                  <p className="font-medium">{brand.companyName}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(brand.createdAt)}</p>
                </div>
                <Badge variant="outline">Brand</Badge>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
