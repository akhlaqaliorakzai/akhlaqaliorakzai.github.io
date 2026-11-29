import type { ApprovalHistoryEntry, CampaignCreatorPerformance, CampaignOverview, PerformanceDataPoint } from "@/types";

function buildTimeline(): PerformanceDataPoint[] {
  const base: Array<[string, number, number, number]> = [
    ["Nov 15", 94000, 2100, 140],
    ["Nov 16", 101000, 2300, 165],
    ["Nov 17", 112000, 2600, 190],
    ["Nov 18", 108000, 2450, 175],
    ["Nov 19", 126000, 2900, 230],
    ["Nov 20", 143000, 3300, 280],
    ["Nov 21", 151000, 3550, 310],
    ["Nov 22", 139000, 3200, 265],
    ["Nov 23", 162000, 3800, 340],
    ["Nov 24", 178000, 4150, 375],
    ["Nov 25", 171000, 3950, 360],
    ["Nov 26", 188000, 4400, 410],
    ["Nov 27", 196000, 4650, 445],
    ["Nov 28", 211000, 5050, 475],
  ];

  return base.map(([date, impressions, clicks, walletActions]) => ({
    date,
    impressions,
    clicks,
    walletActions,
  }));
}

const CREATOR_PERFORMANCE: CampaignCreatorPerformance[] = [
  {
    creatorSlug: "nova-chen",
    creatorName: "Nova Chen",
    impressions: 445000,
    clicks: 20800,
    walletActions: 1240,
    deliverableStatus: "approved",
    payout: 1300,
  },
  {
    creatorSlug: "kai-alvarez",
    creatorName: "Kai Alvarez",
    impressions: 612000,
    clicks: 31200,
    walletActions: 910,
    deliverableStatus: "approved",
    payout: 2100,
  },
  {
    creatorSlug: "mira-okafor",
    creatorName: "Mira Okafor",
    impressions: 540000,
    clicks: 26400,
    walletActions: 620,
    deliverableStatus: "in-review",
    payout: 1800,
  },
  {
    creatorSlug: "theo-lindqvist",
    creatorName: "Theo Lindqvist",
    impressions: 298000,
    clicks: 13200,
    walletActions: 330,
    deliverableStatus: "revision",
    payout: 1600,
  },
  {
    creatorSlug: "dario-rossi",
    creatorName: "Dario Rossi",
    impressions: 412000,
    clicks: 18200,
    walletActions: 280,
    deliverableStatus: "scheduled",
    payout: 1100,
  },
];

const APPROVAL_HISTORY: ApprovalHistoryEntry[] = [
  {
    id: "ah_01",
    creatorName: "Nova Chen",
    action: "paid",
    note: "Onchain payout released for the Cortex Labs explainer.",
    timestamp: "2026-11-27T14:20:00Z",
  },
  {
    id: "ah_02",
    creatorName: "Kai Alvarez",
    action: "approved",
    note: "Final cut approved after minor disclosure update.",
    timestamp: "2026-11-26T09:05:00Z",
  },
  {
    id: "ah_03",
    creatorName: "Mira Okafor",
    action: "submitted",
    note: "Draft submitted for the Glyph Market Season 4 coverage.",
    timestamp: "2026-11-25T18:40:00Z",
  },
  {
    id: "ah_04",
    creatorName: "Theo Lindqvist",
    action: "revision-requested",
    note: "Requested a clearer risk disclosure before publishing.",
    timestamp: "2026-11-24T11:15:00Z",
  },
  {
    id: "ah_05",
    creatorName: "Dario Rossi",
    action: "submitted",
    note: "Outline submitted for the Ironlayer CLI walkthrough.",
    timestamp: "2026-11-22T16:50:00Z",
  },
];

export const CAMPAIGN_OVERVIEW: CampaignOverview = {
  id: "camp_overview",
  projectName: "All active campaigns",
  budget: 320000,
  spent: 184500,
  impressions: 1800000,
  clicks: 42000,
  walletActions: 3100,
  activeCreators: 5,
  timeline: buildTimeline(),
  creatorPerformance: CREATOR_PERFORMANCE,
  approvalHistory: APPROVAL_HISTORY,
};
