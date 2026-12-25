import { useEffect, useRef, useState } from "react";
import { AlertCircle, Briefcase, CheckCircle2, Clock, FileCheck2, RotateCcw, Send, Users } from "lucide-react";
import { PageLoader } from "@/components/shared/page-loader";
import { EmptyState } from "@/components/shared/empty-state";
import { StatTile } from "@/features/tracking/components/stat-tile";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import { APP_ROUTES } from "@/constants/app-routes";
import type { CreatorDashboardStats } from "@/types/campaign-management";

export default function CreatorOverviewPage() {
  const [stats, setStats] = useState<CreatorDashboardStats | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    creatorCampaignsService
      .dashboard()
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setStats(res.stats);
        setHasError(false);
        hasLoadedOnceRef.current = true;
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
        title="Couldn't load your overview"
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
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">Your campaign activity at a glance.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/*
          Available campaigns is exactly what the Discover tab (the
          Campaigns page's default) shows.
        */}
        <StatTile
          icon={Briefcase}
          label="Available campaigns"
          value={String(stats.availableCampaigns)}
          href={APP_ROUTES.creator.campaigns}
        />
        {/* My Applications lists every application with its status, including pending ones. */}
        <StatTile
          icon={Clock}
          label="Pending applications"
          value={String(stats.pendingApplications)}
          href={APP_ROUTES.creator.campaignsTab("applications")}
        />
        {/* My Campaigns lists exactly the campaigns this creator was accepted into. */}
        <StatTile
          icon={CheckCircle2}
          label="Accepted campaigns"
          value={String(stats.acceptedCampaigns)}
          href={APP_ROUTES.creator.campaignsTab("mine")}
        />
        {/*
          The remaining four stats are per-deliverable submission review
          stages, each only visible inside an individual campaign's detail
          page — there is no cross-campaign list of "submissions awaiting
          admin review" (or with-brand / approved / changes-requested) for
          a creator to link to. My Campaigns doesn't surface these either
          (it shows participation status, not deliverable review status),
          so linking there wouldn't actually show the creator what they
          clicked for. Per the instruction not to invent a destination,
          these stay plain, non-interactive tiles — exactly how every other
          StatTile usage in this app already renders without an `href`.
        */}
        <StatTile icon={Send} label="Awaiting admin review" value={String(stats.awaitingAdminReview)} />
        <StatTile icon={Users} label="With brand for review" value={String(stats.withBrandForReview)} />
        <StatTile icon={FileCheck2} label="Approved submissions" value={String(stats.approvedSubmissions)} />
        <StatTile icon={RotateCcw} label="Changes requested" value={String(stats.changesRequested)} />
      </div>
    </div>
  );
}
