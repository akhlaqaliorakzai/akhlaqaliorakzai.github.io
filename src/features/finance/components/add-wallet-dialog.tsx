import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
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
import { creatorFinanceService } from "@/services/creator-finance.service";
import type { Wallet } from "@/types/finance";

const addWalletSchema = z.object({
  address: z.string().trim().min(10, "Enter a wallet address").max(200),
  network: z.string().trim().min(2, "Enter a network (e.g. BEP20)").max(50),
  label: z.string().trim().max(100).optional(),
  isPrimary: z.boolean().optional(),
});

type AddWalletFormValues = z.infer<typeof addWalletSchema>;

interface AddWalletDialogProps {
  onAdded: (wallet: Wallet) => void;
}

export function AddWalletDialog({ onAdded }: AddWalletDialogProps) {
  const [open, setOpen] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddWalletFormValues>({ resolver: zodResolver(addWalletSchema) });

  async function onSubmit(values: AddWalletFormValues) {
    try {
      const wallet = await creatorFinanceService.createWallet(values);
      onAdded(wallet);
      toast.success("Wallet added");
      setOpen(false);
      reset();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't add that wallet.";
      toast.error("Couldn't add wallet", { description: message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="h-4 w-4" />
          Add wallet
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a wallet</DialogTitle>
          <DialogDescription>
            An independent, self-custody wallet address for receiving payments. Never enter a
            private key or seed phrase — we never ask for one.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wallet-address">Address</Label>
            <Input id="wallet-address" placeholder="0x..." aria-invalid={!!errors.address} {...register("address")} />
            {errors.address && <p className="text-xs text-destructive">{errors.address.message}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wallet-network">Network</Label>
            <Input
              id="wallet-network"
              placeholder="e.g. BEP20"
              aria-invalid={!!errors.network}
              {...register("network")}
            />
            {errors.network && <p className="text-xs text-destructive">{errors.network.message}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wallet-label">Label (optional)</Label>
            <Input id="wallet-label" placeholder="e.g. Trust Wallet" {...register("label")} />
          </div>

          <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-accent-violet" {...register("isPrimary")} />
            Set as primary
          </label>

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Add wallet
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
