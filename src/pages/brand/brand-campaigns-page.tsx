import { Briefcase } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function BrandCampaignsPage() {
  return (
    <PortalPlaceholder
      icon={Briefcase}
      title="Your campaigns"
      description="Monitor assigned creators, review submitted content, and approve or reject posts for your own campaigns here — never another brand's."
      milestone="Phase 2"
    />
  );
}
