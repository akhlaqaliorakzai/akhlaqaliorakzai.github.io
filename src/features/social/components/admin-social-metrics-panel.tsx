import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, ExternalLink, FileCheck2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/shared/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MetricReviewStatusBadge } from "@/features/social/components/metric-review-status-badge";
import { CAMPAIGN_PLATFORM_META, CAMPAIGN_PLATFORM_OPTIONS } from "@/constants/campaign-platforms";
import { adminSocialMetricsService } from "@/services/admin-social-metrics.service";
import { ApiError } from "@/services/api-client";
import type { CampaignPlatform } from "@/types/campaign-management";
import type { AdminSocialMetricSubmission, MetricReviewStatus } from "@/types/social";
import { formatDate } from "@/utils/format";

const STATUS_OPTIONS: Array<MetricReviewStatus | "All"> = ["All", "PENDING", "APPROVED", "REJECTED"];
const PLATFORM_OPTIONS: Array<CampaignPlatform | "All"> = ["All", ...CAMPAIGN_PLATFORM_OPTIONS];

export function AdminSocialMetricsPanel() {
  const [page, setPage] = useState(1);
  // Defaults to the review queue's actually-actionable state — pending
  // submissions are what an admin opens this page to act on; "All" mixes
  // them in with already-resolved history, which is why pending items
  // could get buried by newer resolved ones with no filter at all.
  const [statusFilter, setStatusFilter] = useState<MetricReviewStatus | "All">("PENDING");
  const [platformFilter, setPlatformFilter] = useState<CampaignPlatform | "All">("All");
  const [result, setResult] = useState<Awaited<ReturnType<typeof adminSocialMetricsService.list>> | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);

  function load(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminSocialMetricsService
      .list({
        status: statusFilter === "All" ? undefined : statusFilter,
        platform: platformFilter === "All" ? undefined : platformFilter,
        page,
        pageSize: 20,
      })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setResult(res);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, platformFilter, page]);

  async function act(submissionId: string, decision: "APPROVED" | "REJECTED") {
    setActingId(submissionId);
    try {
      await adminSocialMetricsService.review(submissionId, decision, reviewNotes[submissionId]);
      toast.success(decision === "APPROVED" ? "Submission approved" : "Submission rejected");
      load(false);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't update submission", { description: message });
    } finally {
      setActingId(null);
    }
  }

  const filterControl = (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={statusFilter}
        onValueChange={(v) => {
          setStatusFilter(v as MetricReviewStatus | "All");
          setPage(1);
        }}
      >
        <SelectTrigger aria-label="Filter by status" className="w-auto min-w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STATUS_OPTIONS.map((option) => (
            <SelectItem key={option} value={option}>
              {option === "All" ? "All statuses" : option.charAt(0) + option.slice(1).toLowerCase()}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={platformFilter}
        onValueChange={(v) => {
          setPlatformFilter(v as CampaignPlatform | "All");
          setPage(1);
        }}
      >
        <SelectTrigger aria-label="Filter by platform" className="w-auto min-w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PLATFORM_OPTIONS.map((option) => (
            <SelectItem key={option} value={option}>
              {option === "All" ? "All platforms" : CAMPAIGN_PLATFORM_META[option].label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  if (hasError && result === null) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">{filterControl}</div>
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load submissions"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => load(true)}
          isActionLoading={isRetrying}
        />
      </div>
    );
  }

  if (result === null) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">{filterControl}</div>
        <div className="flex flex-col gap-3">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
      </div>
    );
  }

  if (result.items.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">{filterControl}</div>
        <EmptyState
          icon={FileCheck2}
          title={statusFilter === "All" ? "No statistics submissions yet" : `No ${statusFilter.toLowerCase()} submissions`}
          description={
            statusFilter === "All"
              ? "When a creator submits self-reported social stats, they'll show up here for review."
              : "Try a different status filter, or check back later."
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">{filterControl}</div>
      {hasError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
          <span>Couldn't refresh submissions. Showing the last loaded results.</span>
          <Button variant="secondary" size="sm" onClick={() => load(true)} disabled={isRetrying}>
            {isRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Retry
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-3">
        {result.items.map((submission: AdminSocialMetricSubmission) => {
          const meta = CAMPAIGN_PLATFORM_META[submission.socialAccount.platform];
          const canAct = submission.status === "PENDING";
          const isActing = actingId === submission.id;

          return (
            <Card key={submission.id} className="flex flex-col gap-3 p-4" data-testid="social-metric-submission-row">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">
                    {submission.socialAccount.creatorProfile.displayName} · {meta.label}
                  </p>
                  <p className="text-xs text-muted-foreground">Submitted {formatDate(submission.createdAt)}</p>
                </div>
                <MetricReviewStatusBadge status={submission.status} />
              </div>

              <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                {submission.followerCount !== null && <span>{submission.followerCount.toLocaleString()} followers</span>}
                {submission.followingCount !== null && <span>{submission.followingCount.toLocaleString()} following</span>}
                {submission.postCount !== null && <span>{submission.postCount.toLocaleString()} posts</span>}
              </div>

              <a
                href={submission.socialAccount.profileUrl}
                target="_blank"
                rel="noreferrer"
                className="flex w-fit items-center gap-1.5 text-sm text-accent-violet hover:underline"
              >
                View profile
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              {submission.evidenceUrl && (
                <a
                  href={submission.evidenceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-fit items-center gap-1.5 text-sm text-accent-violet hover:underline"
                >
                  View evidence
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {canAct ? (
                <div className="flex flex-col gap-2">
                  <Textarea
                    placeholder="Optional review note..."
                    rows={2}
                    value={reviewNotes[submission.id] ?? ""}
                    onChange={(e) => setReviewNotes((prev) => ({ ...prev, [submission.id]: e.target.value }))}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={isActing} onClick={() => void act(submission.id, "APPROVED")}>
                      {isActing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                      Approve
                    </Button>
                    <Button variant="ghost" size="sm" disabled={isActing} onClick={() => void act(submission.id, "REJECTED")}>
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>
              ) : (
                submission.reviewNote && (
                  <p className="text-xs text-muted-foreground">Review note: "{submission.reviewNote}"</p>
                )
              )}
            </Card>
          );
        })}
      </div>

      <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
    </div>
  );
}
