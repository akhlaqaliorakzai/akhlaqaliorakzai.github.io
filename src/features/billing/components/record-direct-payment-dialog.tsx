import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, PlusCircle } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { adminBillingService } from "@/services/admin-billing.service";
import { ApiError } from "@/services/api-client";
import type { Invoice } from "@/types/billing";

const schema = z.object({
  amountDollars: z.coerce.number().positive("Enter an amount greater than zero"),
  receivedAt: z.string().min(1, "Enter the date the money was received"),
  paymentMethod: z.string().trim().min(2, "Describe how the transfer was made"),
  transactionReference: z.string().trim().optional(),
  adminNotes: z.string().trim().optional(),
});

type FormValues = z.infer<typeof schema>;

interface RecordDirectPaymentDialogProps {
  invoice: Invoice;
  onRecorded: () => void;
}

/** For money received outside the platform with no prior Brand submission — see docs/PHASE8_BRAND_BILLING.md's note on `recordedDirectly`. */
export function RecordDirectPaymentDialog({ invoice, onRecorded }: RecordDirectPaymentDialogProps) {
  const [open, setOpen] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  async function onSubmit(values: FormValues) {
    try {
      await adminBillingService.recordDirectPayment({
        invoiceId: invoice.id,
        amountCents: Math.round(values.amountDollars * 100),
        currency: invoice.currency,
        receivedAt: values.receivedAt,
        paymentMethod: values.paymentMethod,
        transactionReference: values.transactionReference || undefined,
        adminNotes: values.adminNotes || undefined,
      });
      toast.success("Payment recorded");
      setOpen(false);
      reset();
      onRecorded();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't record payment", { description: message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          <PlusCircle className="h-3.5 w-3.5" />
          Record payment received directly
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record a payment received directly</DialogTitle>
          <DialogDescription>
            Use this only when money arrived with no prior submission from the brand — this is clearly marked as
            admin-recorded, separate from a brand-submitted, verified proof.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="direct-amount">Amount ({invoice.currency})</Label>
              <Input id="direct-amount" type="number" step="0.01" min="0" aria-invalid={!!errors.amountDollars} {...register("amountDollars")} />
              {errors.amountDollars && <p className="text-xs text-destructive">{errors.amountDollars.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="direct-received-at">Date received</Label>
              <Input id="direct-received-at" type="date" aria-invalid={!!errors.receivedAt} {...register("receivedAt")} />
              {errors.receivedAt && <p className="text-xs text-destructive">{errors.receivedAt.message}</p>}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="direct-method">Payment method</Label>
            <Input id="direct-method" aria-invalid={!!errors.paymentMethod} {...register("paymentMethod")} />
            {errors.paymentMethod && <p className="text-xs text-destructive">{errors.paymentMethod.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="direct-ref">Transaction reference (optional)</Label>
            <Input id="direct-ref" {...register("transactionReference")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="direct-notes">Notes (optional)</Label>
            <Textarea id="direct-notes" rows={2} {...register("adminNotes")} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Record payment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
