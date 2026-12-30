import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Loader2, Search, Users } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SocialAccountStatusBadge } from "@/features/social/components/social-account-status-badge";
import { CAMPAIGN_PLATFORM_META, CAMPAIGN_PLATFORM_OPTIONS } from "@/constants/campaign-platforms";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminDirectoryService } from "@/services/admin-directory.service";
import type { CampaignPlatform, PaginatedResult } from "@/types/campaign-management";
import type { AdminCreatorSearchResult } from "@/types/admin-creator";
import type { SocialAccountStatus } from "@/types/social";
import { formatDate } from "@/utils/format";

const VERIFICATION_OPTIONS: Array<SocialAccountStatus | "All"> = [
  "All",
  "PROFILE_SUBMITTED",
  "SELF_REPORTED",
  "OAUTH_CONNECTED",
  "OWNERSHIP_VERIFIED",
  "METRICS_API_VERIFIED",
];

export default function AdminCreatorsPage() {
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState<CampaignPlatform | "All">("All");
  const [verificationStatus, setVerificationStatus] = useState<SocialAccountStatus | "All">("All");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PaginatedResult<AdminCreatorSearchResult> | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    else setLoading(true);
    adminDirectoryService
      .searchCreators({
        search: search || undefined,
        platform: platform === "All" ? undefined : platform,
        verificationStatus: verificationStatus === "All" ? undefined : verificationStatus,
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
  }, [search, platform, verificationStatus, page]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Creators</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Search and review every registered creator. No engagement figures or scores are shown
          here — none are calculated anywhere in this app yet.
        </p>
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
            placeholder="Search by name or email..."
            className="pl-10"
          />
        </div>
        <Select
          value={platform}
          onValueChange={(v) => {
            setPlatform(v as CampaignPlatform | "All");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-auto min-w-40 sm:shrink-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All platforms</SelectItem>
            {CAMPAIGN_PLATFORM_OPTIONS.map((p) => (
              <SelectItem key={p} value={p}>
                {CAMPAIGN_PLATFORM_META[p].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={verificationStatus}
          onValueChange={(v) => {
            setVerificationStatus(v as SocialAccountStatus | "All");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-auto min-w-44 sm:shrink-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VERIFICATION_OPTIONS.map((status) => (
              <SelectItem key={status} value={status}>
                {status === "All" ? "All verification statuses" : status}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Card>

      {hasError && !result ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load creators"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => load(true)}
          isActionLoading={isRetrying}
        />
      ) : loading ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full rounded-lg" />
          ))}
        </div>
      ) : !result || result.items.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No creators match those filters"
          description="Try a different search term, platform, or verification status."
        />
      ) : (
        <>
          {hasError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
              <span>Couldn't refresh creators. Showing the last loaded page.</span>
              <Button variant="secondary" size="sm" onClick={() => load(true)} disabled={isRetrying}>
                {isRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Retry
              </Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Creator</TableHead>
                <TableHead>Email</TableHead>
                <TableHead className="hidden md:table-cell">Region</TableHead>
                <TableHead className="hidden lg:table-cell">Joined</TableHead>
                <TableHead>Platforms</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((creator) => (
                <TableRow key={creator.id}>
                  <TableCell className="max-w-[12rem]">
                    <Link
                      to={APP_ROUTES.admin.creatorDetail(creator.id)}
                      className="block truncate font-medium hover:text-accent-violet focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                    >
                      {creator.displayName}
                    </Link>
                  </TableCell>
                  <TableCell className="max-w-[16rem] truncate text-muted-foreground">
                    {creator.user.email}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {creator.countryRegion ?? "Region not set"}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                    {formatDate(creator.createdAt)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {creator.socialAccounts.map((account) => (
                        <SocialAccountStatusBadge key={account.id} status={account.status} />
                      ))}
                    </div>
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
