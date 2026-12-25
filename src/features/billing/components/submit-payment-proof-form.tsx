import { useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { brandBillingService } from "@/services/brand-billing.service";
import { ApiError } from "@/services/api-client";
import type { Invoice } from "@/types/billing";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "application/pdf"];

interface SubmitPaymentProofFormProps {
  invoice: Invoice;
  onSubmitted: () => void;
}

export function SubmitPaymentProofForm({ invoice, onSubmitted }: SubmitPaymentProofFormProps) {
  const [amount, setAmount] = useState(invoice.outstandingCents > 0 ? String(invoice.outstandingCents / 100) : "");
  const [transferDate, setTransferDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [transactionReference, setTransactionReference] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) {
      toast.error("Enter the amount you transferred");
      return;
    }
    if (!transferDate) {
      toast.error("Enter the date you made the transfer");
      return;
    }
    if (!paymentMethod.trim()) {
      toast.error("Describe how you made the transfer");
      return;
    }
    if (!file) {
      toast.error("Attach a receipt or screenshot (JPG, PNG, or PDF)");
      return;
    }

    setIsSubmitting(true);
    try {
      await brandBillingService.submitProof(invoice.id, {
        amountCents: Math.round(Number(amount) * 100),
        currency: invoice.currency,
        claimedTransactionDate: transferDate,
        paymentMethod,
        transactionReference: transactionReference || undefined,
        brandNotes: notes || undefined,
        evidenceFile: file,
      });
      toast.success("Payment proof submitted — we'll verify it and update your invoice.");
      setAmount("");
      setTransferDate("");
      setPaymentMethod("");
      setTransactionReference("");
      setNotes("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      onSubmitted();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't submit payment proof", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="proof-amount">Amount transferred ({invoice.currency})</Label>
          <Input id="proof-amount" type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="proof-date">Transfer date</Label>
          <Input id="proof-date" type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="proof-method">Payment method</Label>
          <Input
            id="proof-method"
            placeholder="e.g. Bank wire, SWIFT transfer"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="proof-reference">Transaction reference (optional)</Label>
          <Input id="proof-reference" value={transactionReference} onChange={(e) => setTransactionReference(e.target.value)} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="proof-notes">Notes (optional)</Label>
        <Textarea id="proof-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="proof-file">Receipt or screenshot (JPG, PNG, or PDF)</Label>
        <Input
          id="proof-file"
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-fit">
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        Submit payment proof
      </Button>
    </form>
  );
}
