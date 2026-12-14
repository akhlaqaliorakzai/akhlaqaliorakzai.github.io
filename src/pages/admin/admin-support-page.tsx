import { LifeBuoy } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function AdminSupportPage() {
  return (
    <PortalPlaceholder
      icon={LifeBuoy}
      title="Support & verification"
      description="Handle creator/brand support requests and verification here, once support channels are finalized."
      milestone="Phase 5"
    />
  );
}
