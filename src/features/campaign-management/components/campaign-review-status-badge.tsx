import { Badge } from "@/components/ui/badge";
import { CAMPAIGN_REVIEW_STATUS_META } from "@/constants/campaign-lifecycle-status";
import type { CampaignReviewStatus } from "@/types/campaign-management";

export function CampaignReviewStatusBadge({ reviewStatus }: { reviewStatus: CampaignReviewStatus }) {
  const meta = CAMPAIGN_REVIEW_STATUS_META[reviewStatus];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
