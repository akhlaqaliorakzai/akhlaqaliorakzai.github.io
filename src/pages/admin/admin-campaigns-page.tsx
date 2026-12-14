import { Briefcase } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function AdminCampaignsPage() {
  return (
    <PortalPlaceholder
      icon={Briefcase}
      title="Create & manage campaigns"
      description="Create campaigns, assign creators, and manage their lifecycle here, once the campaign data model is implemented."
      milestone="Phase 2"
    />
  );
}
