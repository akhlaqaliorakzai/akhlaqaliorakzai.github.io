import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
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

  function refresh() {
    creatorFinanceService.getReferralInfo().then(setInfo);
  }

  useEffect(refresh, []);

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
    </div>
  );
}
