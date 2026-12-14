import { UserCircle } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function CreatorProfilePage() {
  return (
    <PortalPlaceholder
      icon={UserCircle}
      title="Profile & connected accounts"
      description="Manage your profile details, country/region, and connect X (required) plus optional platforms here, once account connection is implemented."
      milestone="Phase 1–3"
    />
  );
}
