import { Badge } from "@/components/ui/badge";
import type { PaymentSubmissionStatus } from "@/types/billing";

const META: Record<PaymentSubmissionStatus, { label: string; variant: "outline" | "success" | "warning" | "destructive" | "violet" }> = {
  SUBMITTED: { label: "Submitted", variant: "warning" },
  UNDER_REVIEW: { label: "Under review", variant: "violet" },
  VERIFIED: { label: "Verified", variant: "success" },
  REJECTED: { label: "Rejected", variant: "destructive" },
};

export function PaymentSubmissionStatusBadge({ status }: { status: PaymentSubmissionStatus }) {
  const meta = META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
