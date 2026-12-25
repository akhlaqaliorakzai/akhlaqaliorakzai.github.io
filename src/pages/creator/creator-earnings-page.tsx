import { useEffect, useRef, useState } from "react";
import { AlertCircle, CircleDollarSign } from "lucide-react";
import { PageLoader } from "@/components/shared/page-loader";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { StatTile } from "@/features/tracking/components/stat-tile";
import { creatorFinanceService } from "@/services/creator-finance.service";
import { PaymentStatusBadge } from "@/features/finance/components/payment-status-badge";
import { formatCents, formatDate } from "@/utils/format";
import type { EarningsSummary, Payment } from "@/types/finance";

export default function CreatorEarningsPage() {
  const [summary, setSummary] = useState<EarningsSummary | null>(null);
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    Promise.all([creatorFinanceService.getEarningsSummary(), creatorFinanceService.listPayments()])
      .then(([summaryRes, paymentsRes]) => {
        if (requestId !== requestIdRef.current) return;
        setSummary(summaryRes);
        setPayments(paymentsRes);
        setHasError(false);
        hasLoadedOnceRef.current = true;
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

  if (hasError && (!summary || !payments)) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load your earnings"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (!summary || !payments) return <PageLoader />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Earnings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A read-only history of payment records an admin has created for you. Nothing here is
          generated automatically from campaign activity.
        </p>
      </div>

      {summary.length > 0 && (
        <div className="flex flex-col gap-4">
          {summary.map((currencySummary) => (
            <div key={currencySummary.currency}>
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">{currencySummary.currency}</h2>
              <div className="grid gap-4 sm:grid-cols-4">
                <StatTile
                  icon={CircleDollarSign}
                  label="Total paid"
                  value={formatCents(currencySummary.totalPaidCents, currencySummary.currency)}
                />
                <StatTile icon={CircleDollarSign} label="Pending" value={String(currencySummary.pendingCount)} />
                <StatTile icon={CircleDollarSign} label="Processing" value={String(currencySummary.processingCount)} />
                <StatTile icon={CircleDollarSign} label="Failed" value={String(currencySummary.failedCount)} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold">Payment history</h2>
        {payments.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              icon={CircleDollarSign}
              title="No payment records yet"
              description="Once an admin creates a payment record for you, it will appear here."
            />
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            {payments.map((payment) => (
              <Card key={payment.id} className="flex flex-col gap-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{formatCents(payment.amountCents, payment.currency)}</p>
                  <PaymentStatusBadge status={payment.status} />
                </div>
                <p className="text-sm text-muted-foreground">{payment.description}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(payment.createdAt)}
                  {payment.txReference && ` · Ref: ${payment.txReference}`}
                </p>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
