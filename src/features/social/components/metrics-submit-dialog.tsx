import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/services/api-client";
import { creatorProfileService } from "@/services/creator-profile.service";
import type { CampaignPlatform } from "@/types/campaign-management";
import type { SocialMetricSubmission } from "@/types/social";
import {
  metricsSubmissionSchema,
  type MetricsSubmissionFormValues,
} from "@/features/social/types/metrics-submission-schema";

interface MetricsSubmitDialogProps {
  platform: CampaignPlatform;
  onSubmitted: (submission: SocialMetricSubmission) => void;
}

export function MetricsSubmitDialog({ platform, onSubmitted }: MetricsSubmitDialogProps) {
  const [open, setOpen] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MetricsSubmissionFormValues>({ resolver: zodResolver(metricsSubmissionSchema) });

  async function onSubmit(values: MetricsSubmissionFormValues) {
    try {
      const submission = await creatorProfileService.submitMetrics(platform, {
        followerCount: values.followerCount,
        followingCount: values.followingCount,
        postCount: values.postCount,
        evidenceUrl: values.evidenceUrl || undefined,
      });
      onSubmitted(submission);
      toast.success("Statistics submitted for review");
      setOpen(false);
      reset();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't submit your statistics.";
      toast.error("Couldn't submit your statistics", { description: message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Submit statistics
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Submit your statistics</DialogTitle>
          <DialogDescription>
            Enter what you can see on your own profile. This is self-reported — an admin reviews it
            before it's shown as reviewed. Nothing here is independently verified.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="metric-followers">Followers</Label>
              <Input id="metric-followers" type="number" min={0} {...register("followerCount")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="metric-following">Following</Label>
              <Input id="metric-following" type="number" min={0} {...register("followingCount")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="metric-posts">Posts</Label>
              <Input id="metric-posts" type="number" min={0} {...register("postCount")} />
            </div>
          </div>
          {errors.followerCount && <p className="text-xs text-destructive">{errors.followerCount.message}</p>}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="metric-evidence">Evidence link (optional)</Label>
            <Input
              id="metric-evidence"
              placeholder="Link to a public screenshot, if you have one"
              aria-invalid={!!errors.evidenceUrl}
              {...register("evidenceUrl")}
            />
            {errors.evidenceUrl && <p className="text-xs text-destructive">{errors.evidenceUrl.message}</p>}
          </div>

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit for review
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
