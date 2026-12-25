import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { CampaignInquiryStatus } from "@/types/campaign-inquiry";

const META: Record<CampaignInquiryStatus, { label: string; variant: NonNullable<BadgeProps["variant"]> }> = {
  NEW: { label: "New", variant: "outline" },
  REVIEWING: { label: "Reviewing", variant: "violet" },
  CONTACTED: { label: "Contacted", variant: "default" },
  ACCEPTED: { label: "Accepted", variant: "success" },
  DECLINED: { label: "Declined", variant: "destructive" },
  CLOSED: { label: "Closed", variant: "outline" },
};

export function CampaignInquiryStatusBadge({ status }: { status: CampaignInquiryStatus }) {
  const meta = META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
