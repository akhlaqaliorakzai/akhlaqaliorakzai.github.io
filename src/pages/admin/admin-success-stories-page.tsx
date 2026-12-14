import { Trophy } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function AdminSuccessStoriesPage() {
  return (
    <PortalPlaceholder
      icon={Trophy}
      title="Manage success stories"
      description="Publish completed campaigns to the public portfolio here, built only from approved performance data."
      milestone="Phase 5"
    />
  );
}
