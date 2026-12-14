import { useEffect, useState } from "react";
import { Briefcase, CheckCircle2, FileCheck2, ListChecks, Send, Users, XCircle } from "lucide-react";
import { PageLoader } from "@/components/shared/page-loader";
import { StatTile } from "@/features/tracking/components/stat-tile";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import type { BrandDashboardStats } from "@/types/campaign-management";

export default function BrandOverviewPage() {
  const [stats, setStats] = useState<BrandDashboardStats | null>(null);

  useEffect(() => {
    brandCampaignsService.dashboard().then((res) => setStats(res.stats));
  }, []);

  if (!stats) return <PageLoader />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">A summary of your campaigns, scoped to your brand only.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={Briefcase} label="Total campaigns" value={String(stats.totalCampaigns)} />
        <StatTile icon={Send} label="Active campaigns" value={String(stats.activeCampaigns)} />
        <StatTile icon={CheckCircle2} label="Completed campaigns" value={String(stats.completedCampaigns)} />
        <StatTile icon={Users} label="Participating creators" value={String(stats.participatingCreators)} />
        <StatTile icon={FileCheck2} label="Awaiting your review" value={String(stats.submissionsAwaitingReview)} />
        <StatTile icon={CheckCircle2} label="Approved submissions" value={String(stats.approvedSubmissions)} />
        <StatTile icon={XCircle} label="Rejected submissions" value={String(stats.rejectedSubmissions)} />
        <StatTile icon={ListChecks} label="Total deliverables" value={String(stats.totalDeliverables)} />
      </div>
    </div>
  );
}
