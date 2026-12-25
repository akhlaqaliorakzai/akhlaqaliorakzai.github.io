import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, AlertTriangle, Inbox, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/shared/pagination";
import { CampaignInquiryStatusBadge } from "@/features/admin/components/campaign-inquiry-status-badge";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminCampaignInquiriesService } from "@/services/admin-campaign-inquiries.service";
import type { CampaignInquiryStatus } from "@/types/campaign-inquiry";
import { formatDate } from "@/utils/format";

const STATUS_OPTIONS: Array<CampaignInquiryStatus | "All"> = [
  "All",
  "NEW",
  "REVIEWING",
  "CONTACTED",
  "ACCEPTED",
  "DECLINED",
  "CLOSED",
];

export default function AdminInquiriesPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CampaignInquiryStatus | "All">("All");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Awaited<ReturnType<typeof adminCampaignInquiriesService.list>> | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminCampaignInquiriesService
      .list({ search: search || undefined, status: status === "All" ? undefined : status, page, pageSize: 20 })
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

  const isFiltered = search !== "" || status !== "All";

  function clearFilters() {
    setSearch("");
    setStatus("All");
    setPage(1);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Campaign Inquiries</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inquiries submitted through the public Start a Campaign form, for your team to review.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, email, or company..."
            className="pl-10"
            aria-label="Search inquiries"
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v as CampaignInquiryStatus | "All");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-auto min-w-44" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {option === "All" ? "All statuses" : option.charAt(0) + option.slice(1).toLowerCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {hasError && !result ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load inquiries"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => load(true)}
          isActionLoading={isRetrying}
        />
      ) : result === null ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      ) : result.items.length === 0 ? (
        isFiltered ? (
          <EmptyState
            icon={Search}
            title="No inquiries match that search or filter"
            description="Try a different search term, or reset the filters to see everything."
            actionLabel="Clear filters"
            onAction={clearFilters}
          />
        ) : (
          <EmptyState
            icon={Inbox}
            title="No campaign inquiries have been submitted yet"
            description="Submissions from the public Start a Campaign form will show up here."
          />
        )
      ) : (
        <>
          {hasError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
              <span>Couldn't refresh inquiries. Showing the last loaded page.</span>
              <Button variant="secondary" size="sm" onClick={() => load(true)} disabled={isRetrying}>
                {isRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Retry
              </Button>
            </div>
          )}
          <div className="flex flex-col gap-2.5">
            {result.items.map((inquiry) => (
              <Link key={inquiry.id} to={APP_ROUTES.admin.inquiryDetail(inquiry.id)}>
                <Card className="flex flex-col gap-2 p-4 transition-colors hover:border-accent-violet/40 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium">{inquiry.contactName}</p>
                      <CampaignInquiryStatusBadge status={inquiry.status} />
                      {inquiry.isPossibleDuplicate && (
                        <Badge variant="warning">
                          <AlertTriangle className="h-3 w-3" />
                          Possible duplicate
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {inquiry.companyName} · {inquiry.email}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs text-muted-foreground">
                    {inquiry.budgetRange && <p>{inquiry.budgetRange}</p>}
                    <p>Submitted {formatDate(inquiry.createdAt)}</p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
          <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
