import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ALLOWED_CAMPAIGN_TRANSITIONS, STATUS_TRANSITION_LABEL } from "@/constants/campaign-transitions";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Campaign, CampaignStatus } from "@/types/campaign-management";

interface CampaignLifecycleControlsProps {
  campaign: Campaign;
  onChanged: (campaign: Campaign) => void;
}

export function CampaignLifecycleControls({ campaign, onChanged }: CampaignLifecycleControlsProps) {
  const [pendingStatus, setPendingStatus] = useState<CampaignStatus | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nextStatuses = ALLOWED_CAMPAIGN_TRANSITIONS[campaign.status];

  async function confirmTransition() {
    if (!pendingStatus) return;
    setIsSubmitting(true);
    try {
      const { campaign: updated } = await adminCampaignsService.changeStatus(campaign.id, pendingStatus);
      onChanged(updated);
      toast.success(`Campaign moved to ${pendingStatus}`);
      setPendingStatus(null);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't change campaign status", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (nextStatuses.length === 0) return null;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {nextStatuses.map((status) => (
          <Button
            key={status}
            variant={status === "ARCHIVED" ? "destructive" : "secondary"}
            size="sm"
            onClick={() => setPendingStatus(status)}
          >
            {STATUS_TRANSITION_LABEL[status]}
          </Button>
        ))}
      </div>

      <ConfirmDialog
        open={pendingStatus !== null}
        onOpenChange={(open) => !open && setPendingStatus(null)}
        title={pendingStatus ? STATUS_TRANSITION_LABEL[pendingStatus] : ""}
        description={
          pendingStatus === "ARCHIVED"
            ? "Archived campaigns stay available for historical reference but can't be reactivated. This cannot be undone."
            : `This will change the campaign's status from ${campaign.status} to ${pendingStatus}.`
        }
        confirmLabel={pendingStatus ? STATUS_TRANSITION_LABEL[pendingStatus] : "Confirm"}
        confirmVariant={pendingStatus === "ARCHIVED" ? "destructive" : "primary"}
        isConfirming={isSubmitting}
        onConfirm={() => void confirmTransition()}
      />
    </>
  );
}
