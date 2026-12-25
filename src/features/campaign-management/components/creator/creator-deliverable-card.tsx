import { useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SubmissionStatusBadge } from "@/features/campaign-management/components/submission-status-badge";
import { CAMPAIGN_PLATFORM_META, CAMPAIGN_PLATFORM_OPTIONS } from "@/constants/campaign-platforms";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { CampaignDeliverable, CampaignPlatform, Submission } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

interface CreatorDeliverableCardProps {
  campaignId: string;
  deliverable: CampaignDeliverable;
  submission?: Submission;
  onSubmitted: () => void;
}

export function CreatorDeliverableCard({ campaignId, deliverable, submission, onSubmitted }: CreatorDeliverableCardProps) {
  const [showForm, setShowForm] = useState(!submission);
  const [postUrl, setPostUrl] = useState("");
  const [platform, setPlatform] = useState<CampaignPlatform | "">(
    (deliverable.platform as CampaignPlatform) || "",
  );
  const [caption, setCaption] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canSubmit = !submission || submission.status === "CHANGES_REQUESTED";
  // `submission.versions` is already ordered newest-first by the backend.
  const latestVersion = submission?.versions[0];
  const previousVersions = submission?.versions.slice(1) ?? [];

  async function handleSubmit() {
    if (!platform || postUrl.trim().length === 0) return;
    setIsSubmitting(true);
    try {
      await creatorCampaignsService.submit(campaignId, {
        deliverableId: deliverable.id,
        postUrl: postUrl.trim(),
        platform,
        caption: caption || undefined,
        notes: notes || undefined,
      });
      toast.success(submission ? "Resubmitted" : "Submitted for review");
      setPostUrl("");
      setCaption("");
      setNotes("");
      setShowForm(false);
      onSubmitted();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't submit", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">{deliverable.title}</p>
          {deliverable.description && <p className="text-sm text-muted-foreground">{deliverable.description}</p>}
          {deliverable.instructions && (
            <p className="mt-1 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Instructions: </span>
              {deliverable.instructions}
            </p>
          )}
          <p className="mt-0.5 text-xs text-muted-foreground">
            {deliverable.platform && `${CAMPAIGN_PLATFORM_META[deliverable.platform].label} · `}
            {deliverable.dueDate ? `Due ${formatDate(deliverable.dueDate)}` : "No due date"}
          </p>
        </div>
        {submission && <SubmissionStatusBadge status={submission.status} />}
      </div>

      {latestVersion && (
        <div className="flex flex-col gap-1 rounded-lg bg-surface p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <a
              href={latestVersion.postUrl}
              target="_blank"
              rel="noreferrer"
              className="flex w-fit items-center gap-1.5 text-sm text-accent-violet hover:underline"
            >
              {previousVersions.length > 0 ? `Current (version ${latestVersion.versionNumber})` : "View your submitted post"}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <span className="text-xs text-muted-foreground">{formatDate(latestVersion.createdAt)}</span>
          </div>
          {latestVersion.caption && <p className="text-sm text-muted-foreground">"{latestVersion.caption}"</p>}
        </div>
      )}

      {previousVersions.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">Previous versions</p>
          {previousVersions.map((version) => (
            <div key={version.id} className="flex flex-col gap-1 rounded-lg bg-surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  href={version.postUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-fit items-center gap-1.5 text-sm text-accent-violet hover:underline"
                >
                  Version {version.versionNumber}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <span className="text-xs text-muted-foreground">{formatDate(version.createdAt)}</span>
              </div>
              {version.caption && <p className="text-sm text-muted-foreground">"{version.caption}"</p>}
            </div>
          ))}
        </div>
      )}

      {submission && submission.reviews.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">Feedback</p>
          {submission.reviews.map((review) => (
            <p key={review.id} className="text-xs text-muted-foreground">
              {review.reviewerRole === "ADMIN" ? "Admin" : "Brand"} · {formatDate(review.createdAt)}
              {review.comments && ` — "${review.comments}"`}
            </p>
          ))}
        </div>
      )}

      {canSubmit && (
        <>
          {!showForm ? (
            <Button variant="secondary" size="sm" className="w-fit" onClick={() => setShowForm(true)}>
              Resubmit
            </Button>
          ) : (
            <div className="flex flex-col gap-3 border-t border-border-subtle pt-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`post-url-${deliverable.id}`}>Post URL</Label>
                  <Input
                    id={`post-url-${deliverable.id}`}
                    value={postUrl}
                    onChange={(e) => setPostUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Platform</Label>
                  <Select value={platform} onValueChange={(v) => setPlatform(v as CampaignPlatform)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select platform" />
                    </SelectTrigger>
                    <SelectContent>
                      {CAMPAIGN_PLATFORM_OPTIONS.map((p) => (
                        <SelectItem key={p} value={p}>
                          {CAMPAIGN_PLATFORM_META[p].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`caption-${deliverable.id}`}>Caption (optional)</Label>
                <Textarea id={`caption-${deliverable.id}`} rows={2} value={caption} onChange={(e) => setCaption(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`notes-${deliverable.id}`}>Notes for the reviewer (optional)</Label>
                <Textarea id={`notes-${deliverable.id}`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <Button
                size="sm"
                className="w-fit"
                disabled={!platform || postUrl.trim().length === 0 || isSubmitting}
                onClick={() => void handleSubmit()}
              >
                {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                {submission ? "Resubmit" : "Submit"}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
