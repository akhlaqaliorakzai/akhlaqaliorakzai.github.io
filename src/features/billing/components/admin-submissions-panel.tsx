import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, Clock, FileCheck2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PaymentSubmissionStatusBadge } from "./payment-submission-status-badge";
import { EvidenceViewButton } from "./evidence-view-button";
import { adminBillingService } from "@/services/admin-billing.service";
import { ApiError } from "@/services/api-client";
import type { PaymentSubmission, PaymentSubmissionStatus } from "@/types/billing";
import { formatCents, formatDate } from "@/utils/format";

const STATUS_OPTIONS: Array<PaymentSubmissionStatus | "All"> = ["All", "SUBMITTED", "UNDER_REVIEW", "VERIFIED", "REJECTED"];

interface AdminBillingSubmissionsPanelProps {
  /** Scopes the list to one invoice (used on the invoice detail page) — omit to show the global cross-invoice review queue. */
  invoiceId?: string;
  /** Defaults to "SUBMITTED" for the global queue (what needs attention first); the invoice-detail view wants everything. */
  defaultStatus?: PaymentSubmissionStatus | "All";
  /** Called after any successful review action — lets the invoice detail page refresh its own paid/outstanding figures. */
  onChanged?: () => void;
}

export function AdminBillingSubmissionsPanel({
  invoiceId,
  defaultStatus = "SUBMITTED",
  onChanged,
}: AdminBillingSubmissionsPanelProps = {}) {
  const [statusFilter, setStatusFilter] = useState<PaymentSubmissionStatus | "All">(invoiceId ? "All" : defaultStatus);
  const [result, setResult] = useState<Awaited<ReturnType<typeof adminBillingService.listSubmissions>> | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ submission: PaymentSubmission; action: "verify" | "reject" } | null>(
    null,
  );

  function refresh(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminBillingService
      .listSubmissions({ invoiceId, status: statusFilter === "All" ? undefined : statusFilter, pageSize: 50 })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setResult(res);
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
    refresh(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, invoiceId]);

  async function act(submissionId: string, action: "under-review" | "reject" | "verify") {
    setActingId(submissionId);
    try {
      if (action === "under-review") {
        await adminBillingService.markUnderReview(submissionId);
        toast.success("Marked under review");
      } else if (action === "reject") {
        const reason = notes[submissionId]?.trim() ?? "";
        // Mirrors the backend's own minimum (rejectSubmissionSchema.adminNotes.min(3))
        // so a too-short reason is caught here with the same message, rather
        // than only surfacing as the generic "Invalid request." the
        // server's Zod validation error produces.
        if (reason.length < 3) {
          toast.error("Explain what's wrong with this submission.");
          return;
        }
        await adminBillingService.reject(submissionId, reason);
        toast.success("Submission rejected");
      } else {
        await adminBillingService.verify(submissionId, { adminNotes: notes[submissionId] || undefined });
        toast.success("Payment verified");
      }
      refresh();
      onChanged?.();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't update submission", { description: message });
    } finally {
      setActingId(null);
    }
  }

  // Verify and Reject are both irreversible-in-practice, consequential
  // decisions (unlike "Mark under review," which is a non-final,
  // reversible status note) — gated behind the same shared ConfirmDialog
  // every other high-consequence admin action in this codebase uses,
  // rather than firing the mutation directly from the button's onClick.
  function requestVerify(submission: PaymentSubmission) {
    setConfirmAction({ submission, action: "verify" });
  }

  function requestReject(submission: PaymentSubmission) {
    const reason = notes[submission.id]?.trim() ?? "";
    // Same validation gate `act()` itself applies before calling the
    // service — checked here too so an invalid reason never even opens a
    // confirmation dialog for a rejection that couldn't succeed anyway.
    if (reason.length < 3) {
      toast.error("Explain what's wrong with this submission.");
      return;
    }
    setConfirmAction({ submission, action: "reject" });
  }

  function handleConfirmedAction() {
    if (!confirmAction) return;
    const { submission, action } = confirmAction;
    void act(submission.id, action).finally(() => setConfirmAction(null));
  }

  return (
    <div className="flex flex-col gap-4">
      <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as PaymentSubmissionStatus | "All")}>
        <SelectTrigger className="w-auto min-w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STATUS_OPTIONS.map((option) => (
            <SelectItem key={option} value={option}>
              {option === "All" ? "All statuses" : option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasError && !result ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load submissions"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => refresh(true)}
          isActionLoading={isRetrying}
        />
      ) : result === null ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
        </div>
      ) : result.items.length === 0 ? (
        <EmptyState icon={FileCheck2} title="Nothing here" description="Payment proof submitted by brands will appear here for review." />
      ) : (
        <div className="flex flex-col gap-3">
          {result.items.map((submission) => {
            const canAct = submission.status === "SUBMITTED" || submission.status === "UNDER_REVIEW";
            const isActing = actingId === submission.id;

            return (
              <Card key={submission.id} className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {submission.invoice?.brand.companyName} · {submission.invoice?.invoiceNumber}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Claimed {formatCents(submission.amountCents, submission.currency)} on{" "}
                      {formatDate(submission.claimedTransactionDate)} via {submission.paymentMethod}
                      {submission.transactionReference && ` · Ref: ${submission.transactionReference}`}
                    </p>
                  </div>
                  <PaymentSubmissionStatusBadge status={submission.status} />
                </div>

                {submission.brandNotes && <p className="text-sm text-muted-foreground">"{submission.brandNotes}"</p>}

                <EvidenceViewButton fetchEvidence={() => adminBillingService.fetchEvidence(submission.id)} />

                {canAct && (
                  <div className="flex flex-col gap-2 border-t border-border-subtle pt-3">
                    <Textarea
                      placeholder="Notes (required to reject, optional to verify)..."
                      rows={2}
                      value={notes[submission.id] ?? ""}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [submission.id]: e.target.value }))}
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={isActing} onClick={() => requestVerify(submission)}>
                        {isActing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        Verify payment
                      </Button>
                      {submission.status === "SUBMITTED" && (
                        <Button variant="secondary" size="sm" disabled={isActing} onClick={() => void act(submission.id, "under-review")}>
                          <Clock className="h-3.5 w-3.5" />
                          Mark under review
                        </Button>
                      )}
                      <Button variant="ghost" size="sm" disabled={isActing} onClick={() => requestReject(submission)}>
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  </div>
                )}

                {submission.status === "REJECTED" && submission.adminNotes && (
                  <p className="text-xs text-destructive">Rejected: {submission.adminNotes}</p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {confirmAction && (
        <ConfirmDialog
          open={confirmAction !== null}
          onOpenChange={(open) => !open && setConfirmAction(null)}
          title={confirmAction.action === "verify" ? "Verify this payment?" : "Reject this payment?"}
          description={
            confirmAction.action === "verify"
              ? `${confirmAction.submission.invoice?.brand.companyName} · ${confirmAction.submission.invoice?.invoiceNumber} — ${formatCents(confirmAction.submission.amountCents, confirmAction.submission.currency)} claimed via ${confirmAction.submission.paymentMethod} on ${formatDate(confirmAction.submission.claimedTransactionDate)}. This marks the payment as verified and recalculates the invoice's paid total.`
              : `${confirmAction.submission.invoice?.brand.companyName} · ${confirmAction.submission.invoice?.invoiceNumber} — ${formatCents(confirmAction.submission.amountCents, confirmAction.submission.currency)} claimed via ${confirmAction.submission.paymentMethod} on ${formatDate(confirmAction.submission.claimedTransactionDate)}. This rejects the submission; it won't count toward the invoice's paid total.`
          }
          confirmLabel={confirmAction.action === "verify" ? "Verify payment" : "Reject"}
          confirmVariant={confirmAction.action === "verify" ? "primary" : "destructive"}
          isConfirming={actingId === confirmAction.submission.id}
          onConfirm={handleConfirmedAction}
        />
      )}
    </div>
  );
}
