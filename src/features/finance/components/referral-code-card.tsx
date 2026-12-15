import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface ReferralCodeCardProps {
  code: string;
}

export function ReferralCodeCard({ code }: ReferralCodeCardProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Referral code copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy — select and copy manually");
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div>
        <h2 className="text-lg font-semibold">Your referral code</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Share this with another creator. If they enter it, you'll both show up as linked here —
          no commission amount is calculated yet (see your Admin team for the latest on this).
        </p>
      </div>
      <div className="flex items-center gap-2">
        <code className="flex-1 rounded-md border border-border-subtle bg-surface-elevated px-3 py-2 text-center text-lg font-semibold tracking-[0.3em]">
          {code}
        </code>
        <Button type="button" variant="outline" size="sm" onClick={() => void handleCopy()}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </Card>
  );
}
