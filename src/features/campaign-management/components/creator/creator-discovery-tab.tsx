import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Briefcase, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { CAMPAIGN_PLATFORM_META, CAMPAIGN_PLATFORM_OPTIONS } from "@/constants/campaign-platforms";
import { APP_ROUTES } from "@/constants/app-routes";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import type { Campaign, CampaignPlatform, PaginatedResult } from "@/types/campaign-management";
import { daysUntil, formatCurrency } from "@/utils/format";

export function CreatorDiscoveryTab() {
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState<CampaignPlatform | "All">("All");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PaginatedResult<Campaign> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    creatorCampaignsService
      .list({ search: search || undefined, platform: platform === "All" ? undefined : platform, page, pageSize: 9 })
      .then((res) => {
        if (active) {
          setResult(res);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [search, platform, page]);

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search campaigns..."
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
      </Card>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : !result || result.items.length === 0 ? (
        <EmptyState icon={Briefcase} title="No campaigns match those filters" description="Check back soon, or try a different search." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((campaign) => {
              const days = campaign.applicationDeadline ? daysUntil(campaign.applicationDeadline) : null;
              return (
                <Link key={campaign.id} to={APP_ROUTES.creator.campaignDetail(campaign.id)}>
                  <Card className="flex h-full flex-col gap-3 p-4 transition-colors hover:border-accent-violet/40">
                    <div>
                      <p className="font-semibold">{campaign.title}</p>
                      <p className="text-xs text-muted-foreground">{campaign.brand?.companyName}</p>
                    </div>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{campaign.description}</p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {campaign.budgetAmount && (
                        <span>{formatCurrency(campaign.budgetAmount)} budget</span>
                      )}
                      {days !== null && <span>{days > 0 ? `${days}d to apply` : "Closing today"}</span>}
                    </div>
                    {campaign.targetPlatforms.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {campaign.targetPlatforms.slice(0, 3).map((p) => (
                          <Badge key={p} variant="outline" className="text-[11px]">
                            {CAMPAIGN_PLATFORM_META[p].label}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </Card>
                </Link>
              );
            })}
          </div>
          <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
