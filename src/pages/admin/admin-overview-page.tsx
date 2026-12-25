import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  LayoutDashboard,
  Send,
  Users,
} from "lucide-react";
import { PageLoader } from "@/components/shared/page-loader";
import { EmptyState } from "@/components/shared/empty-state";
import { StatTile } from "@/features/tracking/components/stat-tile";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { AdminDashboardStats } from "@/types/campaign-management";

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminCampaignsService
      .dashboard()
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setStats(res.stats);
        setHasError(false);
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
  }, []);

  if (hasError && !stats) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load the overview"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (!stats) return <PageLoader />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Admin overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Live counts from the campaign database — nothing here is estimated.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={Briefcase} label="Total campaigns" value={String(stats.totalCampaigns)} />
        <StatTile icon={LayoutDashboard} label="Active campaigns" value={String(stats.activeCampaigns)} />
        <StatTile icon={FileText} label="Draft campaigns" value={String(stats.draftCampaigns)} />
        <StatTile icon={CheckCircle2} label="Completed campaigns" value={String(stats.completedCampaigns)} />
        <StatTile icon={Clock} label="Pending applications" value={String(stats.pendingApplications)} />
        <StatTile icon={FileCheck2} label="Pending submissions" value={String(stats.pendingSubmissions)} />
        <StatTile icon={Send} label="Awaiting brand review" value={String(stats.submissionsAwaitingBrandReview)} />
        <StatTile icon={Users} label="Active participants" value={String(stats.activeParticipants)} />
      </div>
    </div>
  );
}
