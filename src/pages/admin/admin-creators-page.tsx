import { Users } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function AdminCreatorsPage() {
  return (
    <PortalPlaceholder
      icon={Users}
      title="Manage creators"
      description="Review registrations, profiles, connected social accounts, analytics, and scores for every creator here."
      milestone="Phase 1–3"
    />
  );
}
