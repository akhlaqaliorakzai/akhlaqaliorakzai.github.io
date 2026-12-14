import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ExternalLink, FileCheck2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/shared/pagination";
import { MetricReviewStatusBadge } from "@/features/social/components/metric-review-status-badge";
import { CAMPAIGN_PLATFORM_META } from "@/constants/campaign-platforms";
import { adminSocialMetricsService } from "@/services/admin-social-metrics.service";
import { ApiError } from "@/services/api-client";
import type { AdminSocialMetricSubmission } from "@/types/social";
import { formatDate } from "@/utils/format";

export function AdminSocialMetricsPanel() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Awaited<ReturnType<typeof adminSocialMetricsService.list>> | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);

  function refresh() {
    adminSocialMetricsService.list({ page, pageSize: 20 }).then(setResult);
  }

  useEffect(refresh, [page]);

  async function act(submissionId: string, decision: "APPROVED" | "REJECTED") {
    setActingId(submissionId);
    try {
      await adminSocialMetricsService.review(submissionId, decision, reviewNotes[submissionId]);
      toast.success(decision === "APPROVED" ? "Submission approved" : "Submission rejected");
      refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't update submission", { description: message });
    } finally {
      setActingId(null);
    }
  }

  if (result === null) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
    );
  }

  if (result.items.length === 0) {
    return (
      <EmptyState
        icon={FileCheck2}
        title="No statistics submissions yet"
        description="When a creator submits self-reported social stats, they'll show up here for review."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        {result.items.map((submission: AdminSocialMetricSubmission) => {
          const meta = CAMPAIGN_PLATFORM_META[submission.socialAccount.platform];
          const canAct = submission.status === "PENDING";
          const isActing = actingId === submission.id;

          return (
            <Card key={submission.id} className="flex flex-col gap-3 p-4">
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
