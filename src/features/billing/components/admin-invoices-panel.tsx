import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, FileText, Loader2, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/shared/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { InvoiceStatusBadge } from "./invoice-status-badge";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminBillingService } from "@/services/admin-billing.service";
import type { Invoice, InvoiceStatus } from "@/types/billing";
import { formatCents, formatDate } from "@/utils/format";

const STATUS_OPTIONS: Array<InvoiceStatus | "All"> = ["All", "DRAFT", "UNPAID", "PARTIALLY_PAID", "PAID", "VOID"];

export function AdminInvoicesPanel() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<InvoiceStatus | "All">("All");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Awaited<ReturnType<typeof adminBillingService.list>> | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminBillingService
      .list({ search: search || undefined, status: status === "All" ? undefined : status, page, pageSize: 10 })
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
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, page]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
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
        </div>
        <Button asChild>
          <Link to={APP_ROUTES.admin.billingNew}>
            <Plus className="h-4 w-4" />
            New invoice
          </Link>
        </Button>
      </div>

      {hasError && !result ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load invoices"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => load(true)}
          isActionLoading={isRetrying}
        />
      ) : result === null ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      ) : result.items.length === 0 ? (
        <EmptyState icon={FileText} title="No invoices yet" description="Create an invoice for a brand to get started." />
      ) : (
        <>
          {hasError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
              <span>Couldn't refresh invoices. Showing the last loaded page.</span>
              <Button variant="secondary" size="sm" onClick={() => load(true)} disabled={isRetrying}>
                {isRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Retry
              </Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Invoice</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Brand</TableHead>
                <TableHead className="hidden lg:table-cell">Created</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((invoice: Invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="max-w-[10rem]">
                    <Link
                      to={APP_ROUTES.admin.billingInvoiceDetail(invoice.id)}
                      className="block truncate font-medium hover:text-accent-violet focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                    >
                      {invoice.invoiceNumber}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <InvoiceStatusBadge status={invoice.effectiveStatus} />
                  </TableCell>
                  <TableCell className="hidden max-w-[10rem] truncate text-muted-foreground sm:table-cell">
                    {invoice.brand?.companyName ?? "—"}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                    {formatDate(invoice.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <p className="font-medium">{formatCents(invoice.totalAmountCents, invoice.currency)}</p>
                    {invoice.outstandingCents > 0 && invoice.status !== "DRAFT" && (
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
