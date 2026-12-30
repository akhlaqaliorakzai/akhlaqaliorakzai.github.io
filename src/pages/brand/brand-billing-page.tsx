import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Loader2, Receipt, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { PageLoader } from "@/components/shared/page-loader";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatTile } from "@/features/tracking/components/stat-tile";
import { InvoiceStatusBadge } from "@/features/billing/components/invoice-status-badge";
import { APP_ROUTES } from "@/constants/app-routes";
import { brandBillingService } from "@/services/brand-billing.service";
import type { BrandBillingOverview, Invoice, InvoiceStatus } from "@/types/billing";
import { formatCents, formatDate } from "@/utils/format";

const STATUS_OPTIONS: Array<InvoiceStatus | "All"> = ["All", "UNPAID", "PARTIALLY_PAID", "PAID", "VOID"];

export default function BrandBillingPage() {
  const [stats, setStats] = useState<BrandBillingOverview | null>(null);
  const [hasOverviewError, setHasOverviewError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const overviewRequestIdRef = useRef(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<InvoiceStatus | "All">("All");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Awaited<ReturnType<typeof brandBillingService.list>> | null>(null);
  const [hasListError, setHasListError] = useState(false);
  const [isListRetrying, setIsListRetrying] = useState(false);
  const listRequestIdRef = useRef(0);

  function loadOverview(isRetry: boolean) {
    const requestId = ++overviewRequestIdRef.current;
    if (isRetry) setIsRetrying(true);
    brandBillingService
      .overview()
      .then((res) => {
        if (requestId !== overviewRequestIdRef.current) return;
        setStats(res.stats);
        setHasOverviewError(false);
      })
      .catch(() => {
        if (requestId !== overviewRequestIdRef.current) return;
        setHasOverviewError(true);
      })
      .finally(() => {
        if (requestId !== overviewRequestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    loadOverview(false);
  }, []);

  function loadList(isRetry: boolean) {
    const requestId = ++listRequestIdRef.current;
    if (isRetry) setIsListRetrying(true);
    brandBillingService
      .list({ search: search || undefined, status: status === "All" ? undefined : status, page, pageSize: 10 })
      .then((res) => {
        if (requestId !== listRequestIdRef.current) return;
        setResult(res);
        setHasListError(false);
      })
      .catch(() => {
        if (requestId !== listRequestIdRef.current) return;
        setHasListError(true);
      })
      .finally(() => {
        if (requestId !== listRequestIdRef.current) return;
        if (isRetry) setIsListRetrying(false);
      });
  }

  useEffect(() => {
    loadList(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, page]);

  if (hasOverviewError && !stats) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load billing overview"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => loadOverview(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (!stats) return <PageLoader />;

  const totalOutstanding = stats.byCurrency.reduce((sum, c) => sum + c.outstandingCents, 0);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Billing</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your invoices, bank transfer instructions, and payment history. All payments happen by bank transfer outside
          this app — upload your receipt here once you've sent it.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={Receipt} label="Overdue invoices" value={String(stats.overdueInvoiceCount)} />
        <StatTile icon={Receipt} label="Awaiting verification" value={String(stats.awaitingVerificationCount)} />
        {stats.byCurrency.length === 0 ? (
          <StatTile icon={Receipt} label="Outstanding balance" value="—" />
        ) : (
          stats.byCurrency.map((c) => (
            <StatTile key={c.currency} icon={Receipt} label={`Outstanding (${c.currency})`} value={formatCents(c.outstandingCents, c.currency)} />
          ))
        )}
      </div>
      {totalOutstanding === 0 && stats.byCurrency.length > 0 && (
        <p className="text-sm text-muted-foreground">You have no outstanding balance.</p>
      )}

      <Card elevated className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search invoice number..."
            className="pl-10"
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v as InvoiceStatus | "All");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-auto min-w-40 sm:shrink-0">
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
      </Card>

      {result === null && hasListError ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load invoices"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => loadList(true)}
          isActionLoading={isListRetrying}
        />
      ) : result === null ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      ) : result.items.length === 0 ? (
        <EmptyState icon={Receipt} title="No invoices yet" description="Invoices the Builder team issues to you will appear here." />
      ) : (
        <>
          {hasListError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
              <span>Couldn't refresh invoices. Showing the last loaded page.</span>
              <Button variant="secondary" size="sm" onClick={() => loadList(true)} disabled={isListRetrying}>
                {isListRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Retry
              </Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Invoice</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Campaign</TableHead>
                <TableHead className="hidden lg:table-cell">Issued</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((invoice: Invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="max-w-[10rem]">
                    <Link
                      to={APP_ROUTES.brand.billingInvoiceDetail(invoice.id)}
                      className="block truncate font-medium hover:text-accent-violet focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                    >
                      {invoice.invoiceNumber}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <InvoiceStatusBadge status={invoice.effectiveStatus} />
                  </TableCell>
                  <TableCell className="hidden max-w-[12rem] truncate text-muted-foreground sm:table-cell">
                    {invoice.campaign?.title ?? "—"}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                    {invoice.issueDate ? formatDate(invoice.issueDate) : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <p className="font-medium">{formatCents(invoice.totalAmountCents, invoice.currency)}</p>
                    {invoice.outstandingCents > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {formatCents(invoice.outstandingCents, invoice.currency)} outstanding
                      </p>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
