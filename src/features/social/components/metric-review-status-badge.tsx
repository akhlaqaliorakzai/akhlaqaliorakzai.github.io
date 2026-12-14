import { Badge } from "@/components/ui/badge";
import { METRIC_REVIEW_STATUS_META } from "@/constants/social-status";
import type { MetricReviewStatus } from "@/types/social";

export function MetricReviewStatusBadge({ status }: { status: MetricReviewStatus }) {
  const meta = METRIC_REVIEW_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
