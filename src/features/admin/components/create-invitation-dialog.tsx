import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Check, Copy, Loader2, Plus } from "lucide-react";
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
import { adminDirectoryService } from "@/services/admin-directory.service";
import { ROUTES } from "@/constants/routes";
import { createInvitationSchema, type CreateInvitationFormValues } from "@/features/admin/types/invitation-schema";

interface CreateInvitationDialogProps {
  /** Signals the parent to refetch the invitation list (the create response's partial shape doesn't include `status`/`expired`, so there's nothing useful to pass through directly). */
  onCreated: () => void;
}

/**
 * The raw invitation token is only ever returned once, in the create
 * response — never stored, never retrievable again (see
 * backend/src/modules/admin/invitations.service.ts). So this dialog has
 * two steps: the create form, then a one-time "copy this link now" step,
 * same pattern as the backend comment that generated it.
 */
export function CreateInvitationDialog({ onCreated }: CreateInvitationDialogProps) {
  const [open, setOpen] = useState(false);
  const [acceptLink, setAcceptLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateInvitationFormValues>({ resolver: zodResolver(createInvitationSchema) });

  async function onSubmit(values: CreateInvitationFormValues) {
    try {
      const { rawToken } = await adminDirectoryService.createBrandInvitation(values);
      onCreated();
      setAcceptLink(`${window.location.origin}${ROUTES.acceptInvite(rawToken)}`);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't create that invitation.";
      toast.error("Couldn't create invitation", { description: message });
    }
  }

  async function handleCopy() {
    if (!acceptLink) return;
    try {
      await navigator.clipboard.writeText(acceptLink);
      setCopied(true);
      toast.success("Invitation link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy — select and copy manually");
    }
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      reset();
      setAcceptLink(null);
      setCopied(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="h-4 w-4" />
          Invite a brand
        </Button>
      </DialogTrigger>
      <DialogContent>
        {!acceptLink ? (
          <>
            <DialogHeader>
              <DialogTitle>Invite a brand</DialogTitle>
              <DialogDescription>
                Creates a one-time invitation link. There's no email service in this app yet — you'll
                need to copy the link and deliver it to the brand representative yourself.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="invite-email">Brand contact email</Label>
                <Input id="invite-email" type="email" aria-invalid={!!errors.email} {...register("email")} />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="invite-company">Company name</Label>
                <Input id="invite-company" aria-invalid={!!errors.companyName} {...register("companyName")} />
                {errors.companyName && <p className="text-xs text-destructive">{errors.companyName.message}</p>}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="invite-contact">Contact name</Label>
                <Input id="invite-contact" aria-invalid={!!errors.contactName} {...register("contactName")} />
                {errors.contactName && <p className="text-xs text-destructive">{errors.contactName.message}</p>}
              </div>
              <DialogFooter>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create invitation
                </Button>
              </DialogFooter>
            </form>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Invitation created</DialogTitle>
              <DialogDescription>
                Copy this link now — it's shown exactly once and can't be retrieved again. Send it to
                the brand representative through whatever channel you'd use today.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-2 flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded-md border border-border-subtle bg-surface-elevated px-3 py-2 text-xs">
                {acceptLink}
              </code>
              <Button type="button" variant="outline" size="sm" onClick={() => void handleCopy()}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <DialogFooter className="mt-2">
              <Button type="button" onClick={() => handleOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
