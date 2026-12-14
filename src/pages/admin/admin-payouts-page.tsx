import { Banknote } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function AdminPayoutsPage() {
  return (
    <PortalPlaceholder
      icon={Banknote}
      title="Payouts & wallet records"
      description="Review creator wallet addresses and manage payout execution and history here, once the payment system is implemented."
      milestone="Phase 4"
    />
  );
}
