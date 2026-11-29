import type { CampaignStatus, DeliverableStatus } from "@/types";
import type { BadgeProps } from "@/components/ui/badge";

export const CAMPAIGN_STATUS_META: Record<
  CampaignStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  open: { label: "Open", variant: "success" },
  "filling-fast": { label: "Filling fast", variant: "warning" },
  upcoming: { label: "Upcoming", variant: "violet" },
  closed: { label: "Closed", variant: "outline" },
};

export const DELIVERABLE_STATUS_META: Record<
  DeliverableStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  approved: { label: "Approved", variant: "success" },
  "in-review": { label: "In review", variant: "warning" },
  revision: { label: "Revision requested", variant: "destructive" },
  scheduled: { label: "Scheduled", variant: "violet" },
};
