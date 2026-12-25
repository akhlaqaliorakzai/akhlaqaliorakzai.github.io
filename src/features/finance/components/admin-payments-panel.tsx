import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertCircle, CircleDollarSign, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/shared/pagination";
import { PaymentStatusBadge } from "@/features/finance/components/payment-status-badge";
import { CreatePaymentDialog } from "@/features/finance/components/create-payment-dialog";
import { adminFinanceService } from "@/services/admin-finance.service";
import { ApiError } from "@/services/api-client";
import type { AdminPayment, PaymentStatus } from "@/types/finance";
import { formatCents, formatDate } from "@/utils/format";

const STATUS_OPTIONS: Array<PaymentStatus | "All"> = ["All", "PENDING", "PROCESSING", "PAID", "FAILED"];

const NEXT_STATUS: Record<PaymentStatus, PaymentStatus[]> = {
  PENDING: ["PROCESSING", "FAILED"],
  PROCESSING: ["PAID", "FAILED"],
  PAID: [],
  FAILED: [],
};

export function AdminPaymentsPanel() {
  // Deep-linked from the Creator detail page's "View payment history"
  // action (APP_ROUTES.admin.payoutsForCreator) — read directly from the
  // URL (not copied into its own useState) so a browser refresh or a
  // fresh direct navigation always re-applies the same filter, and
  // clearing it (below) only ever has one source of truth to update.
  const [searchParams, setSearchParams] = useSearchParams();
  const creatorProfileId = searchParams.get("creatorProfileId") ?? undefined;
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "All">("All");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Awaited<ReturnType<typeof adminFinanceService.listPayments>> | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const [txRefs, setTxRefs] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);

  function refresh(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminFinanceService
      .listPayments({ status: statusFilter === "All" ? undefined : statusFilter, creatorProfileId, page, pageSize: 20 })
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
  }, [statusFilter, creatorProfileId, page]);
  // Any time the deep-linked creator changes (including arriving from a
  // different creator's link while this page is already mounted), start
  // back on page 1 rather than preserving an unrelated page position.
  useEffect(() => setPage(1), [creatorProfileId]);

  function clearCreatorFilter() {
    const next = new URLSearchParams(searchParams);
    next.delete("creatorProfileId");
    setSearchParams(next, { replace: true });
  }

  async function handleStatusChange(payment: AdminPayment, status: PaymentStatus) {
    setActingId(payment.id);
    try {
      await adminFinanceService.updatePaymentStatus(payment.id, status, txRefs[payment.id]);
      toast.success(`Payment marked ${status.toLowerCase()}`);
      refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't update payment", { description: message });
    } finally {
      setActingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {creatorProfileId && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-elevated px-3.5 py-2 text-sm">
          <span className="text-muted-foreground">Showing payment records for one creator.</span>
          <Button variant="ghost" size="sm" onClick={clearCreatorFilter}>
            <X className="h-3.5 w-3.5" />
            Clear filter
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v as PaymentStatus | "All");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-auto min-w-40">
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
        <CreatePaymentDialog onCreated={() => refresh()} />
      </div>

      {hasError && !result ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load payment records"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => refresh(true)}
          isActionLoading={isRetrying}
        />
      ) : result === null ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ) : result.items.length === 0 ? (
        <EmptyState
          icon={CircleDollarSign}
          title="No payment records"
          description="Create a payment record for a creator to get started."
        />
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {result.items.map((payment) => {
              const isActing = actingId === payment.id;
              const nextOptions = NEXT_STATUS[payment.status];

              return (
                <Card key={payment.id} className="flex flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {payment.creatorProfile.displayName} · {formatCents(payment.amountCents, payment.currency)}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatDate(payment.createdAt)}</p>
                    </div>
                    <PaymentStatusBadge status={payment.status} />
                  </div>

                  <p className="text-sm text-muted-foreground">{payment.description}</p>
                  {payment.txReference && (
                    <p className="text-xs text-muted-foreground">Ref: {payment.txReference}</p>
                  )}

                  {nextOptions.length > 0 && (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Input
                        placeholder="Transaction reference (optional)"
                        value={txRefs[payment.id] ?? ""}
                        onChange={(e) => setTxRefs((prev) => ({ ...prev, [payment.id]: e.target.value }))}
                        className="sm:max-w-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        {nextOptions.map((next) => (
                          <Button
                            key={next}
                            size="sm"
                            variant={next === "FAILED" ? "ghost" : "outline"}
                            disabled={isActing}
                            onClick={() => void handleStatusChange(payment, next)}
                          >
                            {isActing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Mark {next.toLowerCase()}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
          <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
