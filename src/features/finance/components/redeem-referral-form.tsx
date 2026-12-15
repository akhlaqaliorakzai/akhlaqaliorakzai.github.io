import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/services/api-client";
import { creatorFinanceService } from "@/services/creator-finance.service";

interface RedeemReferralFormProps {
  onRedeemed: () => void;
}

export function RedeemReferralForm({ onRedeemed }: RedeemReferralFormProps) {
  const [code, setCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await creatorFinanceService.redeemReferralCode(code.trim());
      toast.success("Referral code applied");
      onRedeemed();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't apply that code.";
      setError(message);
      toast.error("Couldn't apply that code", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div>
        <h2 className="text-lg font-semibold">Were you referred?</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter another creator's referral code here. This can only be done once.
        </p>
      </div>
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-2 sm:flex-row">
        <div className="flex-1">
          <Label htmlFor="redeem-code" className="sr-only">
            Referral code
          </Label>
          <Input
            id="redeem-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. AB12CD34"
            className="uppercase"
          />
        </div>
        <Button type="submit" disabled={isSubmitting || !code.trim()}>
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Apply code
        </Button>
      </form>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </Card>
  );
}
