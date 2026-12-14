import { BadgeCheck } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function CreatorImpactCardPage() {
  return (
    <PortalPlaceholder
      icon={BadgeCheck}
      title="Impact Card"
      description="Generate and share a verified Creator League Impact Card showing your approved stats and achievements here, once this feature is built."
      milestone="Phase 5"
    />
  );
}
