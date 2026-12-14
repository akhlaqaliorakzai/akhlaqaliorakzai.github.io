import { Badge } from "@/components/ui/badge";
import { CAMPAIGN_LIFECYCLE_STATUS_META } from "@/constants/campaign-lifecycle-status";
import type { CampaignStatus } from "@/types/campaign-management";

export function CampaignStatusBadge({ status }: { status: CampaignStatus }) {
  const meta = CAMPAIGN_LIFECYCLE_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
