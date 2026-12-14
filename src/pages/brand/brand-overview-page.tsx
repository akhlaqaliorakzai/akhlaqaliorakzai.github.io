import { LayoutDashboard } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function BrandOverviewPage() {
  return (
    <PortalPlaceholder
      icon={LayoutDashboard}
      title="Brand overview"
      description="A summary of your own campaigns and their performance will appear here, scoped only to your brand, once the campaign system is built."
      milestone="Phase 2"
    />
  );
}
