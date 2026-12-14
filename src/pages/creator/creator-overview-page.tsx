import { LayoutDashboard } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function CreatorOverviewPage() {
  return (
    <PortalPlaceholder
      icon={LayoutDashboard}
      title="Creator overview"
      description="Scores, active campaigns, and recent activity will appear here once the campaign and scoring data layers are built."
      milestone="Phase 2–4"
    />
  );
}
