export type DeliverableStatus = "approved" | "in-review" | "revision" | "scheduled";

export interface PerformanceDataPoint {
  date: string;
  impressions: number;
  clicks: number;
  walletActions: number;
}

export interface CampaignCreatorPerformance {
  creatorSlug: string;
  creatorName: string;
  impressions: number;
  clicks: number;
  walletActions: number;
  deliverableStatus: DeliverableStatus;
  payout: number;
}

export interface ApprovalHistoryEntry {
  id: string;
  creatorName: string;
  action: "submitted" | "approved" | "revision-requested" | "paid";
  note: string;
  timestamp: string;
}

export interface CampaignOverview {
  id: string;
  projectName: string;
  budget: number;
  spent: number;
  impressions: number;
  clicks: number;
  walletActions: number;
  activeCreators: number;
  timeline: PerformanceDataPoint[];
  creatorPerformance: CampaignCreatorPerformance[];
  approvalHistory: ApprovalHistoryEntry[];
}
