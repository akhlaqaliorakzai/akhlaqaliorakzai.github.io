import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Briefcase, Plus, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { CampaignStatusBadge } from "@/features/campaign-management/components/campaign-status-badge";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { Campaign, CampaignStatus, PaginatedResult } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

const STATUS_OPTIONS: Array<CampaignStatus | "All"> = ["All", "DRAFT", "ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"];

export default function AdminCampaignsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CampaignStatus | "All">("All");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PaginatedResult<Campaign & { brand?: { companyName: string } }> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    adminCampaignsService
      .list({ search: search || undefined, status: status === "All" ? undefined : status, page, pageSize: 10 })
      .then((res) => {
        if (active) {
          setResult(res);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [search, status, page]);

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

      <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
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
      </Card>

      {loading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : !result || result.items.length === 0 ? (
        <EmptyState icon={Briefcase} title="No campaigns match those filters" description="Try a different search term or status, or create a new campaign." />
      ) : (
        <>
          <div className="flex flex-col gap-2.5">
            {result.items.map((campaign) => (
              <Link key={campaign.id} to={APP_ROUTES.admin.campaignDetail(campaign.id)}>
                <Card className="flex flex-col gap-2 p-4 transition-colors hover:border-accent-violet/40 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-medium">{campaign.title}</p>
                      <CampaignStatusBadge status={campaign.status} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {campaign.brand?.companyName ?? "—"} · Created {formatDate(campaign.createdAt)}
                    </p>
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
