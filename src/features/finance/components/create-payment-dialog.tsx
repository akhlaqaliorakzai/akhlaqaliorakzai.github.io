import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { isSupportedCurrencyCode } from "@/constants/iso-currency-codes";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ApiError } from "@/services/api-client";
import { adminFinanceService } from "@/services/admin-finance.service";
import { adminDirectoryService, type AdminCreatorListItem } from "@/services/admin-directory.service";
import type { AdminPayment } from "@/types/finance";

const createPaymentSchema = z.object({
  creatorProfileId: z.string().uuid("Select a creator"),
  amountDollars: z.coerce.number().positive("Enter an amount greater than zero"),
  currency: z
    .string()
    .trim()
    .length(3, "Enter a 3-letter currency code")
    .refine(isSupportedCurrencyCode, { message: "Enter a real ISO 4217 currency code (e.g. USD, EUR, GBP)" }),
  description: z.string().trim().min(3, "Describe what this payment is for").max(2000),
});

type CreatePaymentFormValues = z.infer<typeof createPaymentSchema>;

interface CreatePaymentDialogProps {
  onCreated: (payment: AdminPayment) => void;
}

export function CreatePaymentDialog({ onCreated }: CreatePaymentDialogProps) {
  const [open, setOpen] = useState(false);
  const [creators, setCreators] = useState<AdminCreatorListItem[]>([]);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreatePaymentFormValues>({
    resolver: zodResolver(createPaymentSchema),
    defaultValues: { currency: "USD" },
  });

  useEffect(() => {
    if (open && creators.length === 0) {
      adminDirectoryService.listCreators().then((res) => setCreators(res.creators));
    }
  }, [open, creators.length]);

  async function onSubmit(values: CreatePaymentFormValues) {
    try {
      const { payment } = await adminFinanceService.createPayment({
        creatorProfileId: values.creatorProfileId,
        amountCents: Math.round(values.amountDollars * 100),
        currency: values.currency.toUpperCase(),
        description: values.description,
      });
      onCreated(payment);
      toast.success("Payment record created");
      setOpen(false);
      reset();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't create that payment record.";
      toast.error("Couldn't create payment", { description: message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="h-4 w-4" />
          New payment record
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a payment record</DialogTitle>
          <DialogDescription>
            This records that money is owed or has been paid — it never moves funds or calls any
            payment API.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="payment-creator">Creator</Label>
            <Select onValueChange={(value) => setValue("creatorProfileId", value)}>
              <SelectTrigger id="payment-creator">
                <SelectValue placeholder="Select a creator" />
              </SelectTrigger>
              <SelectContent>
                {creators.map((creator) => (
                  <SelectItem key={creator.id} value={creator.id}>
                    {creator.displayName} ({creator.user.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.creatorProfileId && <p className="text-xs text-destructive">{errors.creatorProfileId.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="payment-amount">Amount</Label>
              <Input
                id="payment-amount"
                type="number"
                step="0.01"
                min="0"
                aria-invalid={!!errors.amountDollars}
                {...register("amountDollars")}
              />
              {errors.amountDollars && <p className="text-xs text-destructive">{errors.amountDollars.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="payment-currency">Currency</Label>
              <Input
                id="payment-currency"
                maxLength={3}
                aria-invalid={!!errors.currency}
                {...register("currency", { onChange: (e) => setValue("currency", e.target.value.toUpperCase()) })}
              />
              {errors.currency && <p className="text-xs text-destructive">{errors.currency.message}</p>}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="payment-description">Description</Label>
            <Textarea
              id="payment-description"
              rows={3}
              placeholder="What is this payment for?"
              aria-invalid={!!errors.description}
              {...register("description")}
            />
            {errors.description && <p className="text-xs text-destructive">{errors.description.message}</p>}
          </div>

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create record
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
