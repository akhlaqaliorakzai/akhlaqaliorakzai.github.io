import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { CampaignApplication } from "@/types/campaign-management";

interface CreatorApplyDialogProps {
  campaignId: string;
  campaignTitle: string;
  /**
   * Whether this creator already has an application/participation for this
   * campaign from *before* this component mounted (owned and refreshed by
   * the parent page). Used only to decide whether to render the "Apply"
   * trigger at all once the dialog is closed — never to tear down an
   * open dialog. See `hasAppliedThisSession` below for why that
   * distinction matters.
   */
  alreadyApplied: boolean;
  onApplied: (application: CampaignApplication) => void;
}

export function CreatorApplyDialog({ campaignId, campaignTitle, alreadyApplied, onApplied }: CreatorApplyDialogProps) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedApplication, setSubmittedApplication] = useState<CampaignApplication | null>(null);
  // Set the instant this dialog's own submission succeeds, and never
  // cleared — independent of `alreadyApplied`, which the parent only
  // updates after its own separate `refreshRelationship()` fetch resolves.
  // That fetch can resolve very quickly (sometimes before this component
  // even re-renders with its own success state), and previously the
  // parent's render guard used `!application` to decide whether to mount
  // this component at all — meaning a fast refresh could unmount this
  // whole dialog, success view included, before the creator ever saw or
  // dismissed it. Tracking "did *I* just succeed" locally means the
  // success view's visibility never depends on how fast that unrelated
  // fetch resolves.
  const [hasAppliedThisSession, setHasAppliedThisSession] = useState(false);

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      const { application } = await creatorCampaignsService.apply(campaignId, message || undefined);
      setSubmittedApplication(application);
      setHasAppliedThisSession(true);
      onApplied(application);
      toast.success("Application submitted");
    } catch (err) {
      const errMessage = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't submit application", { description: errMessage });
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setTimeout(() => {
        setMessage("");
        setSubmittedApplication(null);
      }, 200);
    }
  }

  // Once applied (either before this mount, or just now), there's no
  // reason to show a new "Apply" trigger once the dialog itself is
  // closed — but while `open` is still true, this component must keep
  // rendering regardless of `alreadyApplied`, since that's exactly the
  // prop whose fast-arriving update used to tear this dialog down
  // mid-acknowledgment (see the comment above `hasAppliedThisSession`).
  if ((alreadyApplied || hasAppliedThisSession) && !open) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="lg">Apply to this campaign</Button>
      </DialogTrigger>
      <DialogContent>
        {submittedApplication ? (
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <DialogTitle>Application submitted</DialogTitle>
            <DialogDescription>
              Your application to {campaignTitle} is pending admin review.
            </DialogDescription>
            <Button variant="secondary" onClick={() => handleOpenChange(false)}>
              Done
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Apply to {campaignTitle}</DialogTitle>
              <DialogDescription>Add an optional note for the admin team reviewing applications.</DialogDescription>
            </DialogHeader>
            <div className="mt-4 flex flex-col gap-1.5">
              <Label htmlFor="apply-message">Message (optional)</Label>
              <Textarea
                id="apply-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Why you're a good fit, relevant experience, etc."
              />
            </div>
            <DialogFooter>
              <Button disabled={isSubmitting} onClick={() => void handleSubmit()}>
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit application
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
