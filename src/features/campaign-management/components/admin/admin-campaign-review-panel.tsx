import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { CampaignReviewStatusBadge } from "../campaign-review-status-badge";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Campaign, CampaignReview } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

interface AdminCampaignReviewPanelProps {
  campaign: Campaign;
  reviews: CampaignReview[];
  onChanged: (campaign: Campaign) => void;
}

/**
 * Only rendered when `campaign.reviewStatus !== null` — i.e. this campaign
 * was created by a Brand, not Admin. Approving here never activates the
 * campaign (`CampaignStatus` is untouched) — Admin still separately uses
 * `CampaignLifecycleControls` to go live, exactly as before Phase 3.
 */
export function AdminCampaignReviewPanel({ campaign, reviews, onChanged }: AdminCampaignReviewPanelProps) {
  const [comments, setComments] = useState("");
  const [isActing, setIsActing] = useState(false);
  if (!campaign.reviewStatus) return null;

  const canAct = campaign.reviewStatus === "PENDING_REVIEW";

  async function act(action: "APPROVE" | "REJECT" | "REQUEST_CHANGES") {
    setIsActing(true);
    try {
      const { campaign: updated } = await adminCampaignsService.reviewCampaign(campaign.id, action, comments || undefined);
      toast.success("Review recorded");
      setComments("");
      onChanged(updated);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't record review", { description: message });
    } finally {
      setIsActing(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Brand campaign review</h2>
        <CampaignReviewStatusBadge reviewStatus={campaign.reviewStatus} />
      </div>

      {canAct && (
        <div className="flex flex-col gap-2">
          <Textarea
            placeholder="Optional comments for the brand..."
            rows={2}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={isActing} onClick={() => void act("APPROVE")}>
              {isActing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Approve
            </Button>
            <Button variant="secondary" size="sm" disabled={isActing} onClick={() => void act("REQUEST_CHANGES")}>
              <RotateCcw className="h-3.5 w-3.5" />
              Request changes
            </Button>
            <Button variant="ghost" size="sm" disabled={isActing} onClick={() => void act("REJECT")}>
              <XCircle className="h-3.5 w-3.5" />
              Reject
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Approving does not activate the campaign — use the status control above once you're ready to go live.
          </p>
        </div>
      )}

      {reviews.length > 0 && (
        <div className="border-t border-border-subtle pt-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Review history</p>
          <ul className="flex flex-col gap-1.5">
            {reviews.map((review) => (
              <li key={review.id} className="text-xs text-muted-foreground">
                {review.decision} · {formatDate(review.createdAt)}
                {review.reviewer?.email && ` · ${review.reviewer.email}`}
                {review.comments && ` — "${review.comments}"`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
