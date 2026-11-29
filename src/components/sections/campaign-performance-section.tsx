import { ArrowRight, MousePointerClick, TrendingUp, Wallet } from "lucide-react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PerformanceAreaChart } from "@/features/tracking/components/performance-area-chart";
import { HOME_SECTIONS } from "@/constants/sections";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";
import { CAMPAIGN_OVERVIEW } from "@/data/tracking";
import { formatCompactNumber } from "@/utils/format";

const STAT_TILES = [
  { key: "impressions" as const, icon: TrendingUp, label: "Impressions" },
  { key: "clicks" as const, icon: MousePointerClick, label: "Clicks" },
  { key: "walletActions" as const, icon: Wallet, label: "Wallet actions" },
];

export function CampaignPerformanceSection() {
  const navigateToTarget = useSectionNav();

  return (
    <SectionWrapper sectionId={HOME_SECTIONS.campaignPerformance}>
      <Container>
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <SectionHeading
            eyebrow="See what each post actually did"
            title="Every campaign has a live scoreboard"
            description="Impressions, clicks, and wallet actions per creator — so you know exactly who to book again."
          />
          <Button
            variant="secondary"
            onClick={() => navigateToTarget({ type: "route", path: ROUTES.tracking })}
            className="shrink-0"
          >
            Open tracking dashboard
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <Card className="mt-6 grid gap-5 p-5 sm:mt-8 sm:p-6 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="mb-2 text-sm text-muted-foreground">Impressions, last 14 days</p>
            <PerformanceAreaChart data={CAMPAIGN_OVERVIEW.timeline} metric="impressions" />
          </div>

          <div className="flex flex-col justify-center gap-4">
            {STAT_TILES.map((tile) => (
              <div
                key={tile.key}
                className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-violet/15 text-accent-violet">
                    <tile.icon className="h-4 w-4" />
                  </span>
                  <span className="text-sm text-muted-foreground">{tile.label}</span>
                </div>
                <span className="text-lg font-semibold tabular-nums">
                  {formatCompactNumber(CAMPAIGN_OVERVIEW[tile.key])}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </Container>
    </SectionWrapper>
  );
}
