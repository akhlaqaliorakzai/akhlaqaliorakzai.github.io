import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ExternalLink, FileCheck2, Loader2, RotateCcw, Send, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { SubmissionStatusBadge } from "@/features/campaign-management/components/submission-status-badge";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Submission } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

interface AdminSubmissionsPanelProps {
  campaignId?: string;
}

export function AdminSubmissionsPanel({ campaignId }: AdminSubmissionsPanelProps) {
  const [submissions, setSubmissions] = useState<Submission[] | null>(null);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);

  function refresh() {
    adminCampaignsService
      .listSubmissions({ campaignId, pageSize: 50 })
      .then((res) => setSubmissions(res.items));
  }

  useEffect(refresh, [campaignId]);

  async function act(submissionId: string, action: "APPROVE" | "REJECT" | "REQUEST_CHANGES" | "FORWARD_TO_BRAND") {
    setActingId(submissionId);
    try {
      await adminCampaignsService.reviewSubmission(submissionId, action, comments[submissionId]);
      toast.success("Submission updated");
      refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't update submission", { description: message });
    } finally {
      setActingId(null);
    }
  }

  if (submissions === null) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
    );
  }

  if (submissions.length === 0) {
    return <EmptyState icon={FileCheck2} title="No submissions yet" description="Creator submissions will appear here for review." />;
  }

  return (
    <div className="flex flex-col gap-3">
      {submissions.map((submission) => {
        const latestVersion = submission.versions[0];
        const canAct = submission.status === "SUBMITTED";
        const isActing = actingId === submission.id;

        return (
          <Card key={submission.id} className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">
                  {submission.participant.creatorProfile?.displayName ?? "Creator"} · {submission.deliverable.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {!campaignId && `${submission.campaign.title} · `}
                  Submitted {latestVersion ? formatDate(latestVersion.createdAt) : "—"}
                  {submission.versions.length > 1 && ` · v${submission.versions.length}`}
                </p>
              </div>
              <SubmissionStatusBadge status={submission.status} />
            </div>

            {latestVersion && (
              <a
                href={latestVersion.postUrl}
                target="_blank"
                rel="noreferrer"
                className="flex w-fit items-center gap-1.5 text-sm text-accent-violet hover:underline"
              >
                View submitted post
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {latestVersion?.caption && (
              <p className="text-sm text-muted-foreground">"{latestVersion.caption}"</p>
            )}

            {canAct && (
              <div className="flex flex-col gap-2">
                <Textarea
                  placeholder="Optional comments for the creator..."
                  rows={2}
                  value={comments[submission.id] ?? ""}
                  onChange={(e) => setComments((prev) => ({ ...prev, [submission.id]: e.target.value }))}
                />
                <div className="flex flex-wrap gap-2">
                  {submission.campaign.requiresBrandApproval ? (
                    <Button size="sm" disabled={isActing} onClick={() => void act(submission.id, "FORWARD_TO_BRAND")}>
                      {isActing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      Forward to brand
                    </Button>
                  ) : (
                    <Button size="sm" disabled={isActing} onClick={() => void act(submission.id, "APPROVE")}>
                      {isActing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                      Approve
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" disabled={isActing} onClick={() => void act(submission.id, "REQUEST_CHANGES")}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Request changes
                  </Button>
                  <Button variant="ghost" size="sm" disabled={isActing} onClick={() => void act(submission.id, "REJECT")}>
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                </div>
              </div>
            )}

            {submission.reviews.length > 0 && (
              <div className="border-t border-border-subtle pt-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Review history</p>
                <ul className="flex flex-col gap-1.5">
                  {submission.reviews.map((review) => (
                    <li key={review.id} className="text-xs text-muted-foreground">
                      {review.reviewerRole === "ADMIN" ? "Admin" : "Brand"} · {review.decision} ·{" "}
                      {formatDate(review.createdAt)}
                      {review.comments && ` — "${review.comments}"`}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
