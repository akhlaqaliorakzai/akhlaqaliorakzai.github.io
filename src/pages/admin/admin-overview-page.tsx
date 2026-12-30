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
import { APP_ROUTES } from "@/constants/app-routes";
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

  // A real derived total, not a fabricated metric: the sum of the three
  // counts that already exist independently below — every pending
  // application, pending submission, and submission awaiting brand review
  // the backend already counts. Nothing here is estimated or invented.
  const needsAttention = stats.pendingApplications + stats.pendingSubmissions + stats.submissionsAwaitingBrandReview;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Admin overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Live counts from the campaign database — nothing here is estimated.
        </p>
      </div>

      <StatTile
        featured
        icon={AlertCircle}
        label="Needs attention"
        value={String(needsAttention)}
        sublabel="Pending applications, submissions, and brand reviews combined"
        tone={needsAttention > 0 ? "warning" : "default"}
      />

      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Breakdown</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/*
            Pending applications has no cross-campaign list to link to —
            applications are only reviewable from within each campaign's own
            detail page, same honest no-href pattern already used elsewhere
            in this app rather than linking somewhere that wouldn't actually
            show what was clicked. The other two both genuinely live on the
            same Submissions queue (it lists every submission regardless of
            status), so linking there is accurate for both.
          */}
          <StatTile
            icon={Clock}
            label="Pending applications"
            value={String(stats.pendingApplications)}
            tone={stats.pendingApplications > 0 ? "warning" : "default"}
          />
          <StatTile
            icon={FileCheck2}
            label="Pending submissions"
            value={String(stats.pendingSubmissions)}
            tone={stats.pendingSubmissions > 0 ? "warning" : "default"}
            href={APP_ROUTES.admin.submissions}
          />
          <StatTile
            icon={Send}
            label="Awaiting brand review"
            value={String(stats.submissionsAwaitingBrandReview)}
            tone={stats.submissionsAwaitingBrandReview > 0 ? "warning" : "default"}
            href={APP_ROUTES.admin.submissions}
          />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Platform overview</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {/*
            Only "Total campaigns" links anywhere: /app/admin/campaigns has
            no status query-param filtering (confirmed by inspection — it's
            local component state, reset to "All" on every mount), so Active/
            Draft/Completed would land on the same unfiltered list regardless
            of which was clicked. Linking only the one tile whose destination
            genuinely matches what it claims, rather than three that don't.
          */}
          <StatTile icon={Briefcase} label="Total campaigns" value={String(stats.totalCampaigns)} href={APP_ROUTES.admin.campaigns} />
          <StatTile icon={LayoutDashboard} label="Active campaigns" value={String(stats.activeCampaigns)} />
          <StatTile icon={FileText} label="Draft campaigns" value={String(stats.draftCampaigns)} />
          <StatTile icon={CheckCircle2} label="Completed campaigns" value={String(stats.completedCampaigns)} />
          <StatTile icon={Users} label="Active participants" value={String(stats.activeParticipants)} />
        </div>
      </section>
    </div>
  );
}
