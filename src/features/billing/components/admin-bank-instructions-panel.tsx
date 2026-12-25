import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Landmark, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { adminBillingService, type BankInstructionsPayload } from "@/services/admin-billing.service";
import { ApiError } from "@/services/api-client";
import type { BankInstructions } from "@/types/billing";

const BLANK: BankInstructionsPayload = {
  currency: "",
  bankName: "",
  accountTitle: "",
  accountNumber: "",
  iban: "",
  swiftBic: "",
  bankCountry: "",
  additionalInstructions: "",
  isActive: true,
};

export function AdminBankInstructionsPanel() {
  const [instructions, setInstructions] = useState<BankInstructions[] | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<BankInstructionsPayload>(BLANK);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function load(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminBillingService
      .listBankInstructions()
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setInstructions(res.instructions);
        setHasError(false);
        hasLoadedOnceRef.current = true;
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        // A failed refresh after an already-successful load (e.g. right
        // after saving) must not replace the whole panel with a persistent
        // error — the save itself already succeeded independently (its own
        // success toast already fired), so this only means the list may be
        // stale. Keep the original toast-only behavior for that case, and
        // never clear `instructions` — whatever was already on screen stays
        // in place. Only a failure before any successful load gets the
        // persistent, retryable error state.
        if (hasLoadedOnceRef.current) {
          const message = err instanceof ApiError ? err.message : "Something went wrong.";
          toast.error("Couldn't load bank instructions", { description: message });
        } else {
          setHasError(true);
        }
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
  }, []);

  function startEdit(existing?: BankInstructions) {
    setForm(
      existing
        ? {
            currency: existing.currency,
            bankName: existing.bankName,
            accountTitle: existing.accountTitle,
            accountNumber: existing.accountNumber,
            iban: existing.iban ?? "",
            swiftBic: existing.swiftBic ?? "",
            bankCountry: existing.bankCountry,
            additionalInstructions: existing.additionalInstructions ?? "",
            isActive: existing.isActive,
          }
        : BLANK,
    );
    setShowForm(true);
  }

  async function handleSave() {
    if (!form.currency || form.currency.length !== 3) {
      toast.error("Enter a valid 3-letter currency code");
      return;
    }
    if (!form.bankName || !form.accountTitle || !form.accountNumber || !form.bankCountry) {
      toast.error("Bank name, account title, account number, and country are required");
      return;
    }
    setIsSubmitting(true);
    try {
      await adminBillingService.saveBankInstructions({ ...form, currency: form.currency.toUpperCase() });
      toast.success("Bank instructions saved");
      setShowForm(false);
      load(false);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't save bank instructions", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (hasError && instructions === null) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load bank instructions"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Brands see these instructions on an issued invoice, matched to that invoice's currency.
        </p>
        <Button size="sm" variant="secondary" onClick={() => startEdit()}>
          <Plus className="h-3.5 w-3.5" />
          Add currency
        </Button>
      </div>

      {showForm && (
        <Card className="flex flex-col gap-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bank-currency">Currency</Label>
              <Input
                id="bank-currency"
                maxLength={3}
                value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bank-country">Bank country</Label>
              <Input id="bank-country" value={form.bankCountry} onChange={(e) => setForm((f) => ({ ...f, bankCountry: e.target.value }))} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bank-name">Bank name</Label>
            <Input id="bank-name" value={form.bankName} onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bank-account-title">Account title</Label>
              <Input
                id="bank-account-title"
                value={form.accountTitle}
                onChange={(e) => setForm((f) => ({ ...f, accountTitle: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bank-account-number">Account number</Label>
              <Input
                id="bank-account-number"
                value={form.accountNumber}
                onChange={(e) => setForm((f) => ({ ...f, accountNumber: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bank-iban">IBAN (optional)</Label>
              <Input id="bank-iban" value={form.iban ?? ""} onChange={(e) => setForm((f) => ({ ...f, iban: e.target.value }))} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bank-swift">SWIFT / BIC (optional)</Label>
              <Input id="bank-swift" value={form.swiftBic ?? ""} onChange={(e) => setForm((f) => ({ ...f, swiftBic: e.target.value }))} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bank-additional">Additional instructions (optional)</Label>
            <Textarea
              id="bank-additional"
              rows={2}
              value={form.additionalInstructions ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, additionalInstructions: e.target.value }))}
            />
          </div>
          <div className="flex gap-2">
            <Button size="sm" disabled={isSubmitting} onClick={() => void handleSave()} className="w-fit">
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setShowForm(false)} className="w-fit">
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {instructions === null ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      ) : instructions.length === 0 && !showForm ? (
        <EmptyState icon={Landmark} title="No bank instructions configured" description="Add instructions for at least one currency." />
      ) : (
        <div className="flex flex-col gap-2.5">
          {instructions.map((i) => (
            <Card key={i.id} className="flex cursor-pointer flex-col gap-1 p-4 hover:border-accent-violet/40" onClick={() => startEdit(i)}>
              <p className="font-medium">
                {i.currency} — {i.bankName} {!i.isActive && "(inactive)"}
              </p>
              <p className="text-xs text-muted-foreground">
                {i.accountTitle} · {i.accountNumber} · {i.bankCountry}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
