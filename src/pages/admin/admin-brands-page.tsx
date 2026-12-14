import { Building2 } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function AdminBrandsPage() {
  return (
    <PortalPlaceholder
      icon={Building2}
      title="Manage brands"
      description="Create brand accounts and manage their access here, once brand onboarding is implemented."
      milestone="Phase 1"
    />
  );
}
