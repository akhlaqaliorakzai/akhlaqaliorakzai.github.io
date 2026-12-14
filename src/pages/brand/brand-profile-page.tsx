import { UserCircle } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function BrandProfilePage() {
  return (
    <PortalPlaceholder
      icon={UserCircle}
      title="Brand profile"
      description="Your company details and contact information will be manageable here once brand accounts are created by the admin team."
      milestone="Phase 1"
    />
  );
}
