import { Briefcase } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function CreatorCampaignsPage() {
  return (
    <PortalPlaceholder
      icon={Briefcase}
      title="Campaigns & submissions"
      description="Browse open campaigns, apply, and track your submission progress here, once the real campaign/participation system is built."
      milestone="Phase 2"
    />
  );
}
