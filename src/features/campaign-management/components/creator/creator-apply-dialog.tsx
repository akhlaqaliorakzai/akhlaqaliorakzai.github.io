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
  onApplied: (application: CampaignApplication) => void;
}

export function CreatorApplyDialog({ campaignId, campaignTitle, onApplied }: CreatorApplyDialogProps) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedApplication, setSubmittedApplication] = useState<CampaignApplication | null>(null);

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      const { application } = await creatorCampaignsService.apply(campaignId, message || undefined);
      setSubmittedApplication(application);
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
