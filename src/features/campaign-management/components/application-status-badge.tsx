import { Badge } from "@/components/ui/badge";
import { APPLICATION_STATUS_META } from "@/constants/campaign-lifecycle-status";
import type { CampaignApplicationStatus } from "@/types/campaign-management";

export function ApplicationStatusBadge({ status }: { status: CampaignApplicationStatus }) {
  const meta = APPLICATION_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
