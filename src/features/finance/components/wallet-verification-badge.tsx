import { Badge } from "@/components/ui/badge";
import { WALLET_VERIFICATION_STATUS_META } from "@/constants/finance-status";
import type { WalletVerificationStatus } from "@/types/finance";

export function WalletVerificationBadge({ status }: { status: WalletVerificationStatus }) {
  const meta = WALLET_VERIFICATION_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
