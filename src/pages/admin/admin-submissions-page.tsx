import { FileCheck2 } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function AdminSubmissionsPage() {
  return (
    <PortalPlaceholder
      icon={FileCheck2}
      title="Review submissions"
      description="A cross-campaign queue of creator content submissions and approval status will appear here."
      milestone="Phase 2"
    />
  );
}
