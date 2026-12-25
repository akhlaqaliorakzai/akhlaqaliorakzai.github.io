import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Send, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CampaignReviewStatusBadge } from "../campaign-review-status-badge";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Campaign, CampaignReview } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

interface BrandReviewControlsProps {
  campaign: Campaign;
  reviews: CampaignReview[];
  onChanged: (campaign: Campaign) => void;
}

/**
 * Only rendered for a Brand-created campaign (`campaign.reviewStatus !==
 * null`) — an Admin-created campaign has no review workflow to show here at
 * all. See campaign-review-lifecycle.ts on the backend for the exact state
 * machine this mirrors.
 */
export function BrandReviewControls({ campaign, reviews, onChanged }: BrandReviewControlsProps) {
  const [isActing, setIsActing] = useState(false);
  if (!campaign.reviewStatus) return null;

  const canSubmit = campaign.reviewStatus === "DRAFT" || campaign.reviewStatus === "CHANGES_REQUESTED";
  const canWithdraw = campaign.reviewStatus === "PENDING_REVIEW";

  async function handleSubmit() {
    setIsActing(true);
    try {
      const { campaign: updated } = await brandCampaignsService.submitForReview(campaign.id);
      toast.success("Submitted for review");
      onChanged(updated);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't submit for review", { description: message });
    } finally {
      setIsActing(false);
    }
  }

  async function handleWithdraw() {
    setIsActing(true);
    try {
      const { campaign: updated } = await brandCampaignsService.withdrawReview(campaign.id);
      toast.success("Withdrawn — back to draft");
      onChanged(updated);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't withdraw", { description: message });
    } finally {
      setIsActing(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Review status</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {campaign.reviewStatus === "DRAFT" && "Not yet submitted. Finish filling in the campaign, then submit for review."}
            {campaign.reviewStatus === "PENDING_REVIEW" && "Waiting on the Creator League team to review this campaign."}
            {campaign.reviewStatus === "CHANGES_REQUESTED" && "Changes were requested — edit the campaign below, then resubmit."}
            {campaign.reviewStatus === "APPROVED" && "Approved. The Creator League team will activate it when ready."}
            {campaign.reviewStatus === "REJECTED" && "This campaign was not approved."}
          </p>
        </div>
        <CampaignReviewStatusBadge reviewStatus={campaign.reviewStatus} />
      </div>

      <div className="flex flex-wrap gap-2">
        {canSubmit && (
          <Button size="sm" disabled={isActing} onClick={() => void handleSubmit()}>
            {isActing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Submit for review
          </Button>
        )}
        {canWithdraw && (
          <Button variant="secondary" size="sm" disabled={isActing} onClick={() => void handleWithdraw()}>
            {isActing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />}
            Withdraw
          </Button>
        )}
      </div>

      {reviews.length > 0 && (
        <div className="border-t border-border-subtle pt-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Review history</p>
          <ul className="flex flex-col gap-1.5">
            {reviews.map((review) => (
              <li key={review.id} className="text-xs text-muted-foreground">
                {review.decision} · {formatDate(review.createdAt)}
                {review.comments && ` — "${review.comments}"`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
