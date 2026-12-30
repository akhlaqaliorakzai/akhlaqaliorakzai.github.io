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
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">Your campaign activity at a glance.</p>
      </div>

      {/*
        Primary metric: "Accepted campaigns" is the headline "how much am I
        actually doing right now" number for a creator — the other six
        counts are either upstream of it (available/pending, still just
        opportunities) or downstream per-deliverable detail (the pipeline
        section below). My Campaigns lists exactly these accepted campaigns,
        so the link target is real and exact, same as before.
      */}
      <StatTile
        featured
        icon={CheckCircle2}
        label="Accepted campaigns"
        value={String(stats.acceptedCampaigns)}
        sublabel="Campaigns you're actively part of right now"
        href={APP_ROUTES.creator.campaignsTab("mine")}
      />

      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Submission pipeline</h2>
        {/*
          Same four counts as before, same reasoning for why none of them
          link anywhere (no cross-campaign list exists for any of these —
          each is only visible inside an individual campaign's detail page,
          and My Campaigns shows participation status, not deliverable
          review status). "Changes requested" gets the warning tone when
          non-zero since it's the one state that genuinely needs the
          creator to go do something, not just wait.
        */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile icon={Send} label="Awaiting admin review" value={String(stats.awaitingAdminReview)} />
          <StatTile icon={Users} label="With brand for review" value={String(stats.withBrandForReview)} />
          <StatTile icon={FileCheck2} label="Approved submissions" value={String(stats.approvedSubmissions)} />
          <StatTile
            icon={RotateCcw}
            label="Changes requested"
            value={String(stats.changesRequested)}
            tone={stats.changesRequested > 0 ? "warning" : "default"}
          />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Find more campaigns</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <StatTile
            icon={Briefcase}
            label="Available campaigns"
            value={String(stats.availableCampaigns)}
            href={APP_ROUTES.creator.campaigns}
          />
          <StatTile
            icon={Clock}
            label="Pending applications"
            value={String(stats.pendingApplications)}
            href={APP_ROUTES.creator.campaignsTab("applications")}
          />
        </div>
      </section>
    </div>
  );
}
