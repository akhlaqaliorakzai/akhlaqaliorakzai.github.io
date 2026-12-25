import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Banknote, Clock, Receipt } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageLoader } from "@/components/shared/page-loader";
import { StatTile } from "@/features/tracking/components/stat-tile";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminBillingService } from "@/services/admin-billing.service";
import type { FinanceOverview } from "@/types/billing";
import { formatCents, formatDate } from "@/utils/format";

export function AdminFinanceOverviewPanel() {
  const [stats, setStats] = useState<FinanceOverview | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminBillingService
      .overview()
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setStats(res.stats);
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
  }, []);

  if (hasError && !stats) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load the finance overview"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (!stats) return <PageLoader />;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={Clock} label="Overdue invoices" value={String(stats.overdueInvoiceCount)} />
        <StatTile icon={AlertCircle} label="Awaiting verification" value={String(stats.awaitingVerificationCount)} />
        <StatTile icon={Receipt} label="Currencies in use" value={String(stats.byCurrency.length)} />
        <StatTile icon={Banknote} label="Recent payments" value={String(stats.recentPayments.length)} />
      </div>

      {stats.byCurrency.length > 0 && (
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="text-lg font-semibold">Totals by currency</h2>
          <div className="flex flex-col gap-2">
            {stats.byCurrency.map((c) => (
              <div key={c.currency} className="flex items-center justify-between text-sm">
                <span className="font-medium">{c.currency}</span>
                <span className="text-muted-foreground">
                  Invoiced {formatCents(c.invoicedCents, c.currency)} · Received {formatCents(c.receivedCents, c.currency)} · Outstanding{" "}
                  {formatCents(c.outstandingCents, c.currency)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="text-lg font-semibold">Recent invoices</h2>
          {stats.recentInvoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No invoices yet.</p>
          ) : (
            stats.recentInvoices.map((inv) => (
              <Link
                key={inv.id}
                to={APP_ROUTES.admin.billingInvoiceDetail(inv.id)}
                className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-surface-hover"
              >
                <span>
                  {inv.invoiceNumber} · {inv.brand.companyName}
                </span>
                <span className="text-muted-foreground">{formatCents(inv.totalAmountCents, inv.currency)}</span>
              </Link>
            ))
          )}
        </Card>

        <Card className="flex flex-col gap-3 p-5">
          <h2 className="text-lg font-semibold">Recent payments received</h2>
          {stats.recentPayments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
          ) : (
            stats.recentPayments.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-2 py-1.5 text-sm">
                <span>
                  {p.invoice.invoiceNumber} · {p.invoice.brand.companyName}
                  {p.recordedDirectly && " (recorded directly)"}
                </span>
                <span className="text-muted-foreground">
                  {formatCents(p.amountCents, p.currency)} · {formatDate(p.receivedAt)}
                </span>
              </div>
            ))
          )}
        </Card>
      </div>
    </div>
  );
}
