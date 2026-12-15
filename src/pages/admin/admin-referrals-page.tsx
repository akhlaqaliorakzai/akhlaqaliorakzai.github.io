import { AdminReferralsPanel } from "@/features/finance/components/admin-referrals-panel";

export default function AdminReferralsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Referrals</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every creator-to-creator referral relationship. No commission amount is calculated here
          — see docs/OPEN_CLIENT_QUESTIONS.md for why. Revoke a referral if it looks fraudulent or
          was recorded in error.
        </p>
      </div>
      <AdminReferralsPanel />
    </div>
  );
}
