import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageLoader } from "@/components/shared/page-loader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { InvoiceStatusBadge } from "@/features/billing/components/invoice-status-badge";
import { BankInstructionsCard } from "@/features/billing/components/bank-instructions-card";
import { SubmitPaymentProofForm } from "@/features/billing/components/submit-payment-proof-form";
import { BrandSubmissionHistory } from "@/features/billing/components/brand-submission-history";
import { APP_ROUTES } from "@/constants/app-routes";
import { brandBillingService } from "@/services/brand-billing.service";
import { ApiError } from "@/services/api-client";
import type { Invoice, PaymentSubmission } from "@/types/billing";
import { formatCents, formatDate } from "@/utils/format";

export default function BrandBillingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [invoice, setInvoice] = useState<Invoice | undefined>(undefined);
  const [submissions, setSubmissions] = useState<PaymentSubmission[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry = false) {
    if (!id) return;
    const requestId = ++requestIdRef.current;
    if (isRetry) {
      setIsRetrying(true);
    } else {
      // A fresh (non-retry) load happens on mount, when `id` itself
      // changes, and after a successful payment-proof submission (the
      // form's `onSubmitted` callback) — clear any stale error state
      // before each attempt either way.
      setNotFound(false);
      setHasError(false);
    }
    brandBillingService
      .get(id)
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setInvoice(res.invoice);
        setSubmissions(res.submissions);
        setNotFound(false);
        setHasError(false);
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        // A genuine 404 (the invoice doesn't exist, belongs to another
        // brand, or is still an unissued draft) is always authoritative,
        // even on a post-submission refresh. Any other failure (network
        // blip, 500) only ever replaces the page with a full error when no
        // invoice has been loaded yet — see the render logic below, which
        // shows an inline, dismiss-free banner instead once an invoice is
        // already on screen, so a flaky background refresh can never
        // silently turn a successfully loaded invoice into a dead end.
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (hasError && !invoice) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load this invoice"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (notFound) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-xl font-semibold">Invoice not found</h1>
        <Link to={APP_ROUTES.brand.billing} className="text-sm text-accent-violet hover:underline">
          Back to billing
        </Link>
      </div>
    );
  }

  if (!invoice) return <PageLoader />;

  const canSubmitProof = (invoice.status === "UNPAID" || invoice.status === "PARTIALLY_PAID") && invoice.outstandingCents > 0;

  return (
    <div className="flex flex-col gap-6 print:gap-3">
      <div className="flex items-center justify-between print:hidden">
        <Link to={APP_ROUTES.brand.billing} className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />
          Back to billing
        </Link>
        <Button variant="secondary" size="sm" onClick={() => window.print()}>
          <Printer className="h-3.5 w-3.5" />
          Print / Save as PDF
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{invoice.invoiceNumber}</h1>
        <InvoiceStatusBadge status={invoice.effectiveStatus} />
      </div>

      {hasError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive print:hidden">
          <span>Couldn't refresh this invoice. Showing the last loaded details.</span>
          <Button variant="secondary" size="sm" onClick={() => load(true)} disabled={isRetrying}>
            {isRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Retry
          </Button>
        </div>
      )}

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

          <div className="print:hidden">
            <BankInstructionsCard currency={invoice.currency} />
          </div>

          <div className="print:hidden">
            <Tabs defaultValue="submit">
              <TabsList>
                <TabsTrigger value="submit">Submit payment</TabsTrigger>
                <TabsTrigger value="history">Submission history</TabsTrigger>
              </TabsList>
              <TabsContent value="submit" className="mt-4">
                {canSubmitProof ? (
                  <Card className="p-5">
                    <SubmitPaymentProofForm invoice={invoice} onSubmitted={() => load(false)} />
                  </Card>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {invoice.status === "PAID"
                      ? "This invoice is fully paid — no further submissions are needed."
                      : "This invoice isn't currently accepting payment submissions."}
                  </p>
                )}
              </TabsContent>
              <TabsContent value="history" className="mt-4">
                <BrandSubmissionHistory invoiceId={invoice.id} submissions={submissions} />
              </TabsContent>
            </Tabs>
          </div>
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
        </Card>
      </div>
    </div>
  );
}
