import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { CheckCircle2, Loader2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { applicationSchema, type ApplicationFormValues } from "@/features/projects/types/application-schema";
import { applicationsService } from "@/services/applications.service";
import type { Project } from "@/types";

export function ProjectApplicationDialog({ project }: { project: Project }) {
  const [open, setOpen] = useState(false);
  const [referenceId, setReferenceId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationSchema),
  });

  async function onSubmit(values: ApplicationFormValues) {
    try {
      const result = await applicationsService.submit({ projectSlug: project.slug, ...values });
      setReferenceId(result.referenceId);
      toast.success("Application submitted", {
        description: `${project.name} will review it within 2 business days.`,
      });
    } catch {
      toast.error("Something went wrong", {
        description: "Your application couldn't be submitted. Please try again.",
      });
    }
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setTimeout(() => {
        reset();
        setReferenceId(null);
      }, 200);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="lg" className="w-full sm:w-auto" disabled={project.status === "closed"}>
          {project.status === "closed" ? "Campaign closed" : "Apply to this campaign"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {referenceId ? (
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <DialogTitle>Application submitted</DialogTitle>
            <DialogDescription>
              Reference <span className="font-mono text-foreground">{referenceId}</span>. The{" "}
              {project.name} team reviews applications within 2 business days — this is a
              frontend demo, so no real application was sent.
            </DialogDescription>
            <Button variant="secondary" onClick={() => handleOpenChange(false)}>
              Done
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Apply to {project.name}</DialogTitle>
              <DialogDescription>
                Share a few details and the campaign team will follow up if it's a fit.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="app-name">Full name</Label>
                <Input id="app-name" placeholder="Jordan Lee" aria-invalid={!!errors.name} {...register("name")} />
                {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="app-email">Email</Label>
                <Input
                  id="app-email"
                  type="email"
                  placeholder="you@email.com"
                  aria-invalid={!!errors.email}
                  {...register("email")}
                />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="app-profile">Profile or channel URL</Label>
                <Input
                  id="app-profile"
                  placeholder="https://x.com/yourhandle"
                  aria-invalid={!!errors.profileUrl}
                  {...register("profileUrl")}
                />
                {errors.profileUrl && <p className="text-xs text-destructive">{errors.profileUrl.message}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="app-pitch">Why you're a fit</Label>
                <Textarea
                  id="app-pitch"
                  placeholder="Relevant audience, past campaigns, or content ideas for this brief..."
                  aria-invalid={!!errors.pitch}
                  {...register("pitch")}
                />
                {errors.pitch && <p className="text-xs text-destructive">{errors.pitch.message}</p>}
              </div>

              <DialogFooter>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit application
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
