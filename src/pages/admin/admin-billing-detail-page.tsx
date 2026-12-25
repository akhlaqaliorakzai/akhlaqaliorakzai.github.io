import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PageLoader } from "@/components/shared/page-loader";
import { InvoiceStatusBadge } from "@/features/billing/components/invoice-status-badge";
import { AdminBillingSubmissionsPanel } from "@/features/billing/components/admin-submissions-panel";
import { RecordDirectPaymentDialog } from "@/features/billing/components/record-direct-payment-dialog";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminBillingService } from "@/services/admin-billing.service";
import { ApiError } from "@/services/api-client";
import type { Invoice } from "@/types/billing";
import { formatCents, formatDate } from "@/utils/format";

export default function AdminBillingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [invoice, setInvoice] = useState<Invoice | undefined>(undefined);
  const [notFound, setNotFound] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const [confirmingIssue, setConfirmingIssue] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [isActing, setIsActing] = useState(false);

  function refresh(isRetry = false) {
    if (!id) return;
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminBillingService
      .get(id)
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setInvoice(res.invoice);
        setNotFound(false);
        setHasError(false);
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        // A genuine 404 ("this invoice doesn't exist") is a dead end, never
        // retry-able. Any other failure (network blip, 500) is.
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    refresh(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (hasError && !invoice) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load this invoice"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => refresh(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (notFound) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-xl font-semibold">Invoice not found</h1>
        <Link to={APP_ROUTES.admin.billing} className="text-sm text-accent-violet hover:underline">
          Back to billing
        </Link>
      </div>
    );
  }

  if (!invoice) return <PageLoader />;

  async function handleIssue() {
    setIsActing(true);
    try {
      await adminBillingService.issue(invoice!.id);
      toast.success("Invoice issued");
      setConfirmingIssue(false);
      refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't issue invoice", { description: message });
    } finally {
      setIsActing(false);
    }
  }

  async function handleVoid() {
    const reason = voidReason.trim();
    // Mirrors the backend's own minimum (voidInvoiceSchema.reason.min(3)) so
    // a too-short reason is rejected here with the same friendly message,
    // rather than only surfacing as the generic "Invalid request." the
    // server's Zod validation error produces.
    if (reason.length < 3) {
      toast.error("Explain why this invoice is being voided");
      return;
    }
    setIsActing(true);
    try {
      await adminBillingService.void(invoice!.id, reason);
      toast.success("Invoice voided");
      setVoidOpen(false);
      setVoidReason("");
      refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't void invoice", { description: message });
    } finally {
      setIsActing(false);
    }
  }

  const canIssue = invoice.status === "DRAFT";
  const canVoid = invoice.status !== "VOID";
  const canRecordPayment = invoice.status === "UNPAID" || invoice.status === "PARTIALLY_PAID";

  return (
    <div className="flex flex-col gap-6">
      <Link to={APP_ROUTES.admin.billing} className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        Back to billing
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{invoice.invoiceNumber}</h1>
            <InvoiceStatusBadge status={invoice.effectiveStatus} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{invoice.brand?.companyName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canIssue && (
            <Button size="sm" onClick={() => setConfirmingIssue(true)}>
              Issue invoice
            </Button>
          )}
          {canRecordPayment && <RecordDirectPaymentDialog invoice={invoice} onRecorded={refresh} />}
          {canVoid && (
            <Button variant="destructive" size="sm" onClick={() => setVoidOpen(true)}>
              Void
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <h2 className="text-lg font-semibold">Line items</h2>
            {invoice.lineItems && invoice.lineItems.length > 0 ? (
              <div className="mt-3 flex flex-col gap-2">
                {invoice.lineItems.map((li) => (
                  <div key={li.id} className="flex items-center justify-between text-sm">
                    <span>
                      {li.description} × {li.quantity}
                    </span>
                    <span className="text-muted-foreground">{formatCents(li.totalAmountCents, invoice.currency)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Flat amount — no itemized breakdown.</p>
            )}
            {invoice.description && (
              <p className="mt-4 border-t border-border-subtle pt-3 text-sm text-muted-foreground">{invoice.description}</p>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 text-lg font-semibold">Payment submissions</h2>
            <AdminBillingSubmissionsPanel invoiceId={invoice.id} onChanged={refresh} />
          </Card>
        </div>

        <Card className="flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Total amount</span>
            <span className="font-medium">{formatCents(invoice.totalAmountCents, invoice.currency)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Paid</span>
            <span className="font-medium">{formatCents(invoice.amountPaidCents, invoice.currency)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Outstanding</span>
            <span className="font-medium">{formatCents(invoice.outstandingCents, invoice.currency)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Issue date</span>
            <span className="font-medium">{invoice.issueDate ? formatDate(invoice.issueDate) : "—"}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Due date</span>
            <span className="font-medium">{invoice.dueDate ? formatDate(invoice.dueDate) : "—"}</span>
          </div>
          {invoice.campaign && (
            <div className="border-t border-border-subtle pt-3 text-sm">
              <p className="text-muted-foreground">Campaign</p>
              <p className="font-medium">{invoice.campaign.title}</p>
            </div>
          )}
          {invoice.voidReason && (
            <div className="border-t border-border-subtle pt-3 text-sm">
              <Badge variant="destructive">Voided</Badge>
              <p className="mt-1 text-muted-foreground">{invoice.voidReason}</p>
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirmingIssue}
        onOpenChange={setConfirmingIssue}
        title="Issue this invoice?"
        description="The brand will be able to see it and submit payment proof against it. This cannot be undone directly — void and reissue if something needs to change afterward."
        confirmLabel="Issue invoice"
        confirmVariant="primary"
        isConfirming={isActing}
        onConfirm={() => void handleIssue()}
      />

      <Dialog open={voidOpen} onOpenChange={setVoidOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Void this invoice</DialogTitle>
            <DialogDescription>
              This is permanent. To correct the amount, void this one and create a new invoice that supersedes it.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex flex-col gap-1.5">
            <Label htmlFor="void-reason">Reason</Label>
            <Textarea id="void-reason" rows={3} value={voidReason} onChange={(e) => setVoidReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="destructive" onClick={() => void handleVoid()} disabled={isActing}>
              Void invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
