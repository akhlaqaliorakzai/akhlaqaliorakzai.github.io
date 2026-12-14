import { LayoutDashboard } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function AdminOverviewPage() {
  return (
    <PortalPlaceholder
      icon={LayoutDashboard}
      title="Admin overview"
      description="Operational metrics across creators, brands, campaigns, and payouts will appear here as each subsystem is built."
      milestone="Phase 1–6"
    />
  );
}
