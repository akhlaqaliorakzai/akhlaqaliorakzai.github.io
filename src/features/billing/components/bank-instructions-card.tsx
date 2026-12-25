import { useEffect, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, Landmark, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { brandBillingService } from "@/services/brand-billing.service";
import type { BankInstructions } from "@/types/billing";

export function BankInstructionsCard({ currency }: { currency: string }) {
  const [instructions, setInstructions] = useState<BankInstructions | null | undefined>(undefined);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) {
      setIsRetrying(true);
    } else {
      // A fresh (non-retry) load only ever happens when `currency` itself
      // changes — reset to the loading state immediately. Bank instructions
      // are tied to a specific currency, so showing the previous currency's
      // details (or its error state) while a new one loads would
      // misrepresent which account the brand should actually transfer to.
      setInstructions(undefined);
      setHasError(false);
    }
    brandBillingService
      .bankInstructionsFor(currency)
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setInstructions(res.instructions);
        setHasError(false);
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currency]);

  if (hasError && instructions === undefined) {
    return (
      <Card className="flex items-start gap-3 p-5">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
        <div className="flex-1">
          <h2 className="text-lg font-semibold">Couldn't load payment instructions</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Something went wrong reaching the server. Check your connection and try again.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => load(true)} disabled={isRetrying}>
          {isRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Retry
        </Button>
      </Card>
    );
  }

  if (instructions === undefined) return null;

  if (instructions === null) {
    return (
      <Card className="flex items-start gap-3 p-5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500 dark:text-amber-400" />
        <div>
          <h2 className="text-lg font-semibold">Payment instructions unavailable</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Bank transfer instructions for {currency} haven't been configured yet. Contact the platform administrator
            before sending a transfer.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center gap-2">
        <Landmark className="h-5 w-5 text-accent-violet" />
        <h2 className="text-lg font-semibold">Bank transfer instructions</h2>
      </div>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Bank name</p>
          <p className="font-medium">{instructions.bankName}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Account title</p>
          <p className="font-medium">{instructions.accountTitle}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Account number</p>
          <p className="font-medium">{instructions.accountNumber}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Bank country</p>
          <p className="font-medium">{instructions.bankCountry}</p>
        </div>
        {instructions.iban && (
          <div>
            <p className="text-xs text-muted-foreground">IBAN</p>
            <p className="font-medium">{instructions.iban}</p>
          </div>
        )}
        {instructions.swiftBic && (
          <div>
            <p className="text-xs text-muted-foreground">SWIFT / BIC</p>
            <p className="font-medium">{instructions.swiftBic}</p>
          </div>
        )}
      </div>
      {instructions.additionalInstructions && (
        <p className="border-t border-border-subtle pt-3 text-sm text-muted-foreground">{instructions.additionalInstructions}</p>
      )}
    </Card>
  );
}
