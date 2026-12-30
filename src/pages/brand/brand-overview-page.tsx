import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Bell,
  Briefcase,
  CheckCircle2,
  FileCheck2,
  ListChecks,
  Plus,
  Send,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageLoader } from "@/components/shared/page-loader";
import { EmptyState } from "@/components/shared/empty-state";
import { StatTile } from "@/features/tracking/components/stat-tile";
import { CampaignStatusBadge } from "@/features/campaign-management/components/campaign-status-badge";
import { CampaignReviewStatusBadge } from "@/features/campaign-management/components/campaign-review-status-badge";
import { APP_ROUTES } from "@/constants/app-routes";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import { notificationsService } from "@/services/notifications.service";
import type { BrandDashboardStats } from "@/types/campaign-management";
import type { Notification } from "@/types/notification";
import { formatDate } from "@/utils/format";

export default function BrandOverviewPage() {
  const [stats, setStats] = useState<BrandDashboardStats | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const [activity, setActivity] = useState<Notification[] | null>(null);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    brandCampaignsService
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

  // Independent of the dashboard request above — a notifications failure
  // already falls back to an empty list rather than blocking the page, and
  // must keep doing so regardless of whether the dashboard load succeeds,
  // fails, or is retried.
  useEffect(() => {
    notificationsService
      .list({ pageSize: 5 })
      .then((res) => setActivity(res.items))
      .catch(() => setActivity([]));
  }, []);

  if (hasError && !stats) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load your overview"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (!stats) return <PageLoader />;

  const pendingDrafts = stats.draftCampaigns;
  const pendingChanges = stats.changesRequestedCampaigns;
  const pendingSubmissions = stats.submissionsAwaitingReview;
  const hasPendingActions = pendingDrafts > 0 || pendingChanges > 0 || pendingSubmissions > 0;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">A summary of your campaigns, scoped to your brand only.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to={APP_ROUTES.brand.campaignNew}>
              <Plus className="h-4 w-4" />
              Create campaign
            </Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link to={APP_ROUTES.brand.campaigns}>
              <Briefcase className="h-4 w-4" />
              View campaigns
            </Link>
          </Button>
        </div>
      </div>

      {hasPendingActions && (
        <Card className="flex flex-col gap-3 border-accent-violet/30 p-5">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-accent-violet" />
            <h2 className="text-sm font-semibold">Pending actions</h2>
          </div>
          <div className="flex flex-col gap-2 text-sm">
            {pendingDrafts > 0 && (
              <Link
                to={APP_ROUTES.brand.campaigns}
                className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-surface-hover"
              >
                <span>
                  {pendingDrafts} draft campaign{pendingDrafts === 1 ? "" : "s"} not yet submitted for review
                </span>
                <span className="text-accent-violet">Review drafts →</span>
              </Link>
            )}
            {pendingChanges > 0 && (
              <Link
                to={APP_ROUTES.brand.campaigns}
                className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-surface-hover"
              >
                <span>
                  {pendingChanges} campaign{pendingChanges === 1 ? "" : "s"} with changes requested by the
                  Builder team
                </span>
                <span className="text-accent-violet">Edit and resubmit →</span>
              </Link>
            )}
            {pendingSubmissions > 0 && (
              <Link
                to={APP_ROUTES.brand.campaigns}
                className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-surface-hover"
              >
                <span>
                  {pendingSubmissions} creator submission{pendingSubmissions === 1 ? "" : "s"} awaiting your review
                </span>
                <span className="text-accent-violet">Review submissions →</span>
              </Link>
            )}
          </div>
        </Card>
      )}

      {/*
        Primary metric: "Active campaigns" is the headline "what's actually
        running right now" number for a brand — everything else (totals,
        completed, submission counts) is either historical or detail that
        belongs in the compact row below, not competing for top billing.
      */}
      <StatTile
        featured
        icon={Send}
        label="Active campaigns"
        value={String(stats.activeCampaigns)}
        sublabel={`${stats.totalCampaigns} total campaign${stats.totalCampaigns === 1 ? "" : "s"} created`}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card elevated className="flex min-w-0 flex-col gap-3 p-5">
          <h2 className="text-lg font-semibold">Recent campaigns</h2>
          {stats.recentCampaigns.length === 0 ? (
            <EmptyState icon={Briefcase} title="No campaigns yet" description="Create your first campaign to see it here." />
          ) : (
            <div className="flex flex-col gap-2">
              {stats.recentCampaigns.map((c) => (
                <Link
                  key={c.id}
                  to={APP_ROUTES.brand.campaignDetail(c.id)}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2 hover:bg-surface-hover"
                >
                  <span className="min-w-0 truncate text-sm font-medium">{c.title}</span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <CampaignStatusBadge status={c.status} />
                    {c.reviewStatus && <CampaignReviewStatusBadge reviewStatus={c.reviewStatus} />}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card elevated className="flex flex-col gap-3 p-5">
          <h2 className="text-lg font-semibold">Recent activity</h2>
          {activity === null ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : activity.length === 0 ? (
            <EmptyState icon={Bell} title="No activity yet" description="Updates on your campaigns will show up here." />
          ) : (
            <div className="flex flex-col gap-2">
              {activity.map((n) => (
                <div key={n.id} className="flex flex-col gap-0.5 rounded-lg px-2 py-2">
                  <span className={n.readAt ? "text-sm text-muted-foreground" : "text-sm font-medium"}>{n.title}</span>
                  {n.body && <span className="text-xs text-muted-foreground">{n.body}</span>}
                  <span className="text-[11px] text-muted-foreground">{formatDate(n.createdAt)}</span>
                </div>
              ))}
              <Link to={APP_ROUTES.notifications} className="mt-1 text-xs text-accent-violet hover:underline">
                View all notifications
              </Link>
            </div>
          )}
        </Card>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Campaign &amp; submission totals</h2>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
          <StatTile icon={Briefcase} label="Total campaigns" value={String(stats.totalCampaigns)} />
          <StatTile icon={CheckCircle2} label="Completed" value={String(stats.completedCampaigns)} />
          <StatTile icon={Users} label="Participating creators" value={String(stats.participatingCreators)} />
          <StatTile
            icon={FileCheck2}
            label="Awaiting your review"
            value={String(stats.submissionsAwaitingReview)}
            tone={stats.submissionsAwaitingReview > 0 ? "warning" : "default"}
          />
          <StatTile icon={CheckCircle2} label="Approved submissions" value={String(stats.approvedSubmissions)} />
          <StatTile icon={XCircle} label="Rejected submissions" value={String(stats.rejectedSubmissions)} />
          <StatTile icon={ListChecks} label="Total deliverables" value={String(stats.totalDeliverables)} />
        </div>
      </section>
    </div>
  );
}
