import { Badge } from "@/components/ui/badge";
import { REFERRAL_STATUS_META } from "@/constants/finance-status";
import type { ReferralStatus } from "@/types/finance";

export function ReferralStatusBadge({ status }: { status: ReferralStatus }) {
  const meta = REFERRAL_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
