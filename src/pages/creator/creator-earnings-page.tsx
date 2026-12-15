import { useEffect, useState } from "react";
import { CircleDollarSign } from "lucide-react";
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

  useEffect(() => {
    creatorFinanceService.getEarningsSummary().then(setSummary);
    creatorFinanceService.listPayments().then(setPayments);
  }, []);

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

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile icon={CircleDollarSign} label="Total paid" value={formatCents(summary.totalPaidCents)} />
        <StatTile icon={CircleDollarSign} label="Pending" value={String(summary.pendingCount)} />
        <StatTile icon={CircleDollarSign} label="Processing" value={String(summary.processingCount)} />
      </div>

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
