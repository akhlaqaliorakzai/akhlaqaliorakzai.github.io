import { Badge } from "@/components/ui/badge";
import { SOCIAL_ACCOUNT_STATUS_META } from "@/constants/social-status";
import type { SocialAccountStatus } from "@/types/social";

export function SocialAccountStatusBadge({ status }: { status: SocialAccountStatus }) {
  const meta = SOCIAL_ACCOUNT_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
