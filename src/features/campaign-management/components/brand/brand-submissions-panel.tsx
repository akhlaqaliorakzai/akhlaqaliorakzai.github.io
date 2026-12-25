import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, ExternalLink, FileCheck2, Loader2, RotateCcw, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { SubmissionStatusBadge } from "@/features/campaign-management/components/submission-status-badge";
import { CAMPAIGN_PLATFORM_META } from "@/constants/campaign-platforms";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Submission } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

/**
 * A brand-visible status note for the cases where `SubmissionStatusBadge`
 * alone doesn't tell the whole story. Deliberately doesn't say anything
 * about *why* in the SUBMITTED/CHANGES_REQUESTED cases — that reasoning may
 * be a private Admin<->Creator round the brand was never meant to see (see
 * Phase 0's fix in submissions.service.ts); this only ever states the
 * (non-private) fact of where the submission currently sits.
 */
function statusNote(submission: Submission): string | null {
  if (submission.status === "SUBMITTED" || submission.status === "ADMIN_REVIEW") {
    return "With the Creator League team for initial review — you'll see it here if it's forwarded to you.";
  }
  if (submission.status === "BRAND_REVIEW") {
    return "Forwarded to you — your decision is needed.";
  }
  // APPROVED / REJECTED / CHANGES_REQUESTED: if no brand-visible review
  // exists, Admin decided directly without ever forwarding it (an
  // explicitly supported path — see submission-lifecycle.ts) — the brand
  // was never asked to act, so say so rather than leaving a decided
  // submission with no visible explanation.
  if (submission.reviews.length === 0) {
    return "Decided directly by the Creator League team — no action was needed from you.";
  }
  return null;
}

interface BrandSubmissionsPanelProps {
  campaignId?: string;
}

export function BrandSubmissionsPanel({ campaignId }: BrandSubmissionsPanelProps) {
  const [submissions, setSubmissions] = useState<Submission[] | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);

  function load(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    brandCampaignsService
      .listSubmissions({ campaignId, pageSize: 50 })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setSubmissions(res.items);
        setHasError(false);
        hasLoadedOnceRef.current = true;
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        // A failed refresh after an already-successful load (e.g. right
        // after approving/rejecting a submission) must not replace the
        // visible list with a full-page error — the review action itself
        // already succeeded, so this just means the view may be stale.
        if (hasLoadedOnceRef.current) {
          toast.error("Couldn't refresh submissions", { description: "Showing what was last loaded." });
        } else {
          setHasError(true);
        }
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  async function act(submissionId: string, action: "APPROVE" | "REJECT" | "REQUEST_CHANGES") {
    setActingId(submissionId);
    try {
      await brandCampaignsService.reviewSubmission(submissionId, action, comments[submissionId]);
      toast.success("Submission updated");
      load(false);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't update submission", { description: message });
    } finally {
      setActingId(null);
    }
  }

  if (hasError && submissions === null) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load submissions"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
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
    return (
      <EmptyState
        icon={FileCheck2}
        title="No submissions yet"
        description="Creator submissions for this campaign will appear here, including any forwarded to you for review."
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {submissions.map((submission) => {
        const latestVersion = submission.versions[0];
        const canAct = submission.status === "BRAND_REVIEW";
        const isActing = actingId === submission.id;

        const note = statusNote(submission);

        return (
          <Card key={submission.id} className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">
                  Creator: {submission.participant.creatorProfile?.displayName ?? "Unknown"}
                </p>
                <p className="text-sm text-muted-foreground">
                  Deliverable: {submission.deliverable.title}
                  {submission.versions.length > 1 && ` · v${submission.versions.length}`}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {!campaignId && `${submission.campaign.title} · `}
                  Submitted {latestVersion ? formatDate(latestVersion.createdAt) : "—"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {submission.deliverable.platform && (
                  <Badge variant="outline">{CAMPAIGN_PLATFORM_META[submission.deliverable.platform].label}</Badge>
                )}
                <SubmissionStatusBadge status={submission.status} />
              </div>
            </div>

            {note && <p className="text-xs text-muted-foreground">{note}</p>}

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
            {latestVersion?.caption && <p className="text-sm text-muted-foreground">"{latestVersion.caption}"</p>}

            {canAct && (
              <div className="flex flex-col gap-2 border-t border-border-subtle pt-3">
                <Textarea
                  placeholder="Optional comments for the creator..."
                  rows={2}
                  value={comments[submission.id] ?? ""}
                  onChange={(e) => setComments((prev) => ({ ...prev, [submission.id]: e.target.value }))}
                />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={isActing} onClick={() => void act(submission.id, "APPROVE")}>
                    {isActing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    Approve
                  </Button>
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
