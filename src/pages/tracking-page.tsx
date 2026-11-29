import { useEffect, useState } from "react";
import { MousePointerClick, PiggyBank, TrendingUp, Users, Wallet, WalletCards } from "lucide-react";
import { Container } from "@/components/shared/container";
import { PageLoader } from "@/components/shared/page-loader";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApprovalHistory } from "@/features/tracking/components/approval-history";
import { CreatorPerformanceTable } from "@/features/tracking/components/creator-performance-table";
import { PerformanceAreaChart } from "@/features/tracking/components/performance-area-chart";
import { StatTile } from "@/features/tracking/components/stat-tile";
import { trackingService } from "@/services/tracking.service";
import type { CampaignOverview, PerformanceDataPoint } from "@/types";
import { formatCompactNumber, formatCurrency } from "@/utils/format";

type Metric = keyof Omit<PerformanceDataPoint, "date">;

const METRIC_TABS: { value: Metric; label: string }[] = [
  { value: "impressions", label: "Impressions" },
  { value: "clicks", label: "Clicks" },
  { value: "walletActions", label: "Wallet actions" },
];

export default function TrackingPage() {
  const [overview, setOverview] = useState<CampaignOverview | null>(null);
  const [metric, setMetric] = useState<Metric>("impressions");

  useEffect(() => {
    let active = true;
    trackingService.getOverview().then((data) => {
      if (active) setOverview(data);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!overview) return <PageLoader />;

  return (
    <div className="py-14 sm:py-20">
      <Container>
        <div className="max-w-2xl">
          <span className="text-xs font-medium uppercase tracking-wider text-accent-violet">
            Campaign tracking
          </span>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            {overview.projectName}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            Impressions, clicks, and wallet actions across every creator currently running a
            deliverable — updated as approvals move through the workspace.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile icon={TrendingUp} label="Impressions" value={formatCompactNumber(overview.impressions)} />
          <StatTile icon={MousePointerClick} label="Clicks" value={formatCompactNumber(overview.clicks)} />
          <StatTile icon={Wallet} label="Wallet actions" value={formatCompactNumber(overview.walletActions)} />
          <StatTile icon={Users} label="Active creators" value={String(overview.activeCreators)} />
        </div>

        <Card className="mt-6 p-6">
          <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <PiggyBank className="h-4 w-4" />
            Campaign budget
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-lg font-semibold">
              {formatCurrency(overview.spent)}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                of {formatCurrency(overview.budget)} spent
              </span>
            </span>
            <span className="text-sm text-muted-foreground">
              {Math.round((overview.spent / overview.budget) * 100)}%
            </span>
          </div>
          <Progress value={overview.spent} max={overview.budget} className="mt-3" />
        </Card>

        <Card className="mt-6 p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold">Performance over time</h2>
            <Tabs value={metric} onValueChange={(v) => setMetric(v as Metric)}>
              <TabsList>
                {METRIC_TABS.map((tab) => (
                  <TabsTrigger key={tab.value} value={tab.value}>
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
          <div className="mt-4">
            <PerformanceAreaChart data={overview.timeline} metric={metric} height={300} />
          </div>
        </Card>

        <div className="mt-10 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Card className="p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <WalletCards className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-lg font-semibold">Creator ranking &amp; deliverables</h2>
            </div>
            <CreatorPerformanceTable rows={overview.creatorPerformance} />
          </Card>

          <Card className="p-6">
            <h2 className="mb-5 text-lg font-semibold">Approval history</h2>
            <ApprovalHistory entries={overview.approvalHistory} />
          </Card>
        </div>
      </Container>
    </div>
  );
}
