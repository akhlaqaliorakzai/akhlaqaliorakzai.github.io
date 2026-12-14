import { Share2 } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function AdminReferralsPage() {
  return (
    <PortalPlaceholder
      icon={Share2}
      title="Referrals & commission rates"
      description="Manage referral records and the configurable commission percentages here — these are never hardcoded, per the confirmed requirement."
      milestone="Phase 4"
    />
  );
}
