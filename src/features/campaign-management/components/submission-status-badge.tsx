import { Badge } from "@/components/ui/badge";
import { SUBMISSION_STATUS_META } from "@/constants/campaign-lifecycle-status";
import type { SubmissionStatus } from "@/types/campaign-management";

export function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  const meta = SUBMISSION_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
