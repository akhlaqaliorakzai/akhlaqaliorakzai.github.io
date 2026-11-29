import { motion } from "framer-motion";
import { ArrowRight, Compass, Wallet2 } from "lucide-react";
import { Container } from "@/components/shared/container";
import { Button } from "@/components/ui/button";
import { HOME_SECTIONS } from "@/constants/sections";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";
import { PLATFORM_STATS } from "@/data/stats";
import { CAMPAIGN_OVERVIEW } from "@/data/tracking";
import { formatCompactNumber } from "@/utils/format";

export function HeroSection() {
  const navigateToTarget = useSectionNav();

  return (
    <section
      id={HOME_SECTIONS.hero}
      data-scroll-section
      className="relative overflow-hidden pt-14 pb-10 sm:pt-20 sm:pb-16 lg:pt-24 lg:pb-20"
    >
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_60%_60%_at_50%_0%,black,transparent)]" />
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-accent-violet/25 blur-[100px]" />
      <div className="pointer-events-none absolute -right-20 top-40 h-80 w-80 rounded-full bg-accent-fuchsia/20 blur-[110px]" />

      <Container className="relative grid gap-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="flex flex-col gap-7"
        >
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
            Now onboarding Q1 campaigns
          </span>

          <h1 className="text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            From brief to onchain payout,{" "}
            <span className="text-gradient">in four moves</span>
          </h1>

          <p className="max-w-xl text-balance text-lg leading-relaxed text-muted-foreground">
            Creator League ranks vetted Web3 creators by real performance, not follower counts.
            Pick your lineup, approve the content, and pay out onchain the moment work is done —
            no spreadsheets, no DMs, no wallet screenshots.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button size="lg" onClick={() => navigateToTarget({ type: "route", path: ROUTES.startCampaign })}>
              Start a campaign
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onClick={() => navigateToTarget({ type: "route", path: ROUTES.projects })}
            >
              <Compass className="h-4 w-4" />
              Explore projects
            </Button>
          </div>

          <dl className="grid grid-cols-2 gap-6 pt-6 sm:grid-cols-4">
            {PLATFORM_STATS.map((stat) => (
              <div key={stat.id} className="flex flex-col gap-1 border-l border-border-subtle pl-4">
                <dt className="text-xs text-muted-foreground">{stat.label}</dt>
                <dd className="text-xl font-semibold tracking-tight">{stat.value}</dd>
              </div>
            ))}
          </dl>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: "easeOut", delay: 0.15 }}
          className="relative"
        >
          <div className="animate-float pointer-events-none absolute -right-6 -top-8 h-16 w-16 rounded-2xl bg-gradient-to-br from-accent-blue to-accent-violet opacity-80 [animation-delay:1s]" />
          <div className="animate-float pointer-events-none absolute -bottom-10 -left-6 h-12 w-12 rounded-full bg-gradient-to-br from-accent-fuchsia to-accent-violet opacity-70" />

          <div className="border-gradient relative rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Live campaign scorecard</p>
                <p className="text-lg font-semibold">{CAMPAIGN_OVERVIEW.projectName}</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-violet/15 text-accent-violet">
                <Wallet2 className="h-4 w-4" />
              </span>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-3">
              <div className="rounded-lg bg-surface p-3">
                <p className="text-xs text-muted-foreground">Impressions</p>
                <p className="text-lg font-semibold">{formatCompactNumber(CAMPAIGN_OVERVIEW.impressions)}</p>
              </div>
              <div className="rounded-lg bg-surface p-3">
                <p className="text-xs text-muted-foreground">Clicks</p>
                <p className="text-lg font-semibold">{formatCompactNumber(CAMPAIGN_OVERVIEW.clicks)}</p>
              </div>
              <div className="rounded-lg bg-surface p-3">
                <p className="text-xs text-muted-foreground">Wallet actions</p>
                <p className="text-lg font-semibold">{formatCompactNumber(CAMPAIGN_OVERVIEW.walletActions)}</p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3">
              {CAMPAIGN_OVERVIEW.creatorPerformance.slice(0, 3).map((row) => (
                <div key={row.creatorSlug} className="flex items-center gap-3">
                  <span className="w-24 shrink-0 truncate text-sm text-muted-foreground">
                    {row.creatorName}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-accent-violet to-accent-fuchsia"
                      style={{ width: `${Math.min(100, (row.walletActions / 1300) * 100)}%` }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    {row.walletActions} actions
                  </span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </Container>
    </section>
  );
}
