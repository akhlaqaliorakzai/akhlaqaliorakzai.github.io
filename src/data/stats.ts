export interface PlatformStat {
  id: string;
  label: string;
  value: string;
}

export const PLATFORM_STATS: PlatformStat[] = [
  { id: "creators", label: "Vetted creators", value: "340+" },
  { id: "paid", label: "Paid onchain", value: "$2.4M" },
  { id: "campaigns", label: "Campaigns run", value: "180+" },
  { id: "reply", label: "Avg. brief turnaround", value: "2 days" },
];
