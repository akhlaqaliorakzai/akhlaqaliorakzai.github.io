import { Badge } from "@/components/ui/badge";
import { PAYMENT_STATUS_META } from "@/constants/finance-status";
import type { PaymentStatus } from "@/types/finance";

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const meta = PAYMENT_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
