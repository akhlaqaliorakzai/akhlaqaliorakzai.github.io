import { CircleDollarSign } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function CreatorEarningsPage() {
  return (
    <PortalPlaceholder
      icon={CircleDollarSign}
      title="Earnings & payment records"
      description="A read-only history of your campaign earnings and payment records will appear here once the payment system exists."
      milestone="Phase 4"
    />
  );
}
