import { useEffect, useState } from "react";
import { Briefcase, CheckCircle2, Clock, FileCheck2, RotateCcw, Send } from "lucide-react";
import { PageLoader } from "@/components/shared/page-loader";
import { StatTile } from "@/features/tracking/components/stat-tile";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import type { CreatorDashboardStats } from "@/types/campaign-management";

export default function CreatorOverviewPage() {
  const [stats, setStats] = useState<CreatorDashboardStats | null>(null);

  useEffect(() => {
    creatorCampaignsService.dashboard().then((res) => setStats(res.stats));
  }, []);

  if (!stats) return <PageLoader />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">Your campaign activity at a glance.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile icon={Briefcase} label="Available campaigns" value={String(stats.availableCampaigns)} />
        <StatTile icon={Clock} label="Pending applications" value={String(stats.pendingApplications)} />
        <StatTile icon={CheckCircle2} label="Accepted campaigns" value={String(stats.acceptedCampaigns)} />
        <StatTile icon={Send} label="Pending reviews" value={String(stats.pendingReviews)} />
        <StatTile icon={FileCheck2} label="Approved submissions" value={String(stats.approvedSubmissions)} />
        <StatTile icon={RotateCcw} label="Changes requested" value={String(stats.changesRequested)} />
      </div>
    </div>
  );
}
