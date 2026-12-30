import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Briefcase, Loader2, Plus, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CampaignStatusBadge } from "@/features/campaign-management/components/campaign-status-badge";
import { CampaignReviewStatusBadge } from "@/features/campaign-management/components/campaign-review-status-badge";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { Campaign, CampaignStatus, PaginatedResult } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

const STATUS_OPTIONS: Array<CampaignStatus | "All"> = ["All", "DRAFT", "ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"];

export default function AdminCampaignsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CampaignStatus | "All">("All");
  const [pendingReviewOnly, setPendingReviewOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PaginatedResult<Campaign & { brand?: { companyName: string } }> | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) {
      setIsRetrying(true);
    } else {
      setLoading(true);
      setHasError(false);
    }
    adminCampaignsService
      .list({
        search: search || undefined,
        status: status === "All" ? undefined : status,
        reviewStatus: pendingReviewOnly ? "PENDING_REVIEW" : undefined,
        page,
        pageSize: 10,
      })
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
        else setLoading(false);
      });
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, pendingReviewOnly, page]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Campaigns</h1>
          <p className="mt-1 text-sm text-muted-foreground">Create and manage every campaign on the platform.</p>
        </div>
        <Button asChild>
          <Link to={APP_ROUTES.admin.campaignNew}>
            <Plus className="h-4 w-4" />
            New campaign
          </Link>
        </Button>
      </div>

      <Card elevated className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by title or description..."
            className="pl-10"
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v as CampaignStatus | "All");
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
        <Button
          type="button"
          variant={pendingReviewOnly ? "primary" : "outline"}
          size="sm"
          className="sm:shrink-0"
          onClick={() => {
            setPendingReviewOnly((v) => !v);
            setPage(1);
          }}
        >
          Pending brand review
        </Button>
      </Card>

      {loading ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full rounded-lg" />
          ))}
        </div>
      ) : hasError && !result ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load campaigns"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => load(true)}
          isActionLoading={isRetrying}
        />
      ) : !result || result.items.length === 0 ? (
        <EmptyState icon={Briefcase} title="No campaigns match those filters" description="Try a different search term or status, or create a new campaign." />
      ) : (
        <>
          {hasError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
              <span>Couldn't refresh campaigns. Showing the last loaded results.</span>
              <Button variant="secondary" size="sm" onClick={() => load(true)} disabled={isRetrying}>
                {isRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Retry
              </Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Campaign</TableHead>
                <TableHead className="hidden sm:table-cell">Brand</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Review</TableHead>
                <TableHead className="hidden lg:table-cell">Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((campaign) => (
                <TableRow key={campaign.id}>
                  <TableCell className="max-w-[14rem]">
                    <Link
                      to={APP_ROUTES.admin.campaignDetail(campaign.id)}
                      className="block truncate font-medium hover:text-accent-violet focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                    >
                      {campaign.title}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden max-w-[10rem] truncate text-muted-foreground sm:table-cell">
                    {campaign.brand?.companyName ?? "—"}
                  </TableCell>
                  <TableCell>
                    <CampaignStatusBadge status={campaign.status} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {campaign.reviewStatus ? <CampaignReviewStatusBadge reviewStatus={campaign.reviewStatus} /> : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                    {formatDate(campaign.createdAt)}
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
