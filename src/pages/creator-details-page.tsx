import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Bookmark, Eye, Gauge, Radar, Users, Wallet } from "lucide-react";
import { Container } from "@/components/shared/container";
import { EntityAvatar } from "@/components/shared/entity-avatar";
import { PageLoader } from "@/components/shared/page-loader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PLATFORM_ICONS } from "@/constants/platform-icons";
import { ROUTES } from "@/constants/routes";
import { useShortlist } from "@/features/creators/hooks/use-shortlist";
import { creatorsService } from "@/services/creators.service";
import type { Creator } from "@/types";
import { cn } from "@/utils/cn";
import { formatCompactNumber, formatCurrency, formatDate, formatPercent } from "@/utils/format";

export default function CreatorDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const [creator, setCreator] = useState<Creator | null | undefined>(undefined);
  const { isShortlisted, toggle } = useShortlist();

  useEffect(() => {
    if (!slug) return;
    let active = true;
    creatorsService.getBySlug(slug).then((found) => {
      if (active) setCreator(found ?? null);
    });
    return () => {
      active = false;
    };
  }, [slug]);

  if (creator === undefined) return <PageLoader />;

  if (creator === null) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <h1 className="text-2xl font-semibold">Creator not found</h1>
        <Link to={ROUTES.creators} className="text-sm font-medium text-accent-violet hover:underline">
          Back to creators
        </Link>
      </div>
    );
  }

  const shortlisted = isShortlisted(creator.slug);

  const STAT_TILES = [
    { icon: Users, label: "Audience", value: formatCompactNumber(creator.audienceSize) },
    { icon: Gauge, label: "Engagement", value: formatPercent(creator.engagementRate) },
    { icon: Radar, label: "Avg. reach", value: formatCompactNumber(creator.avgReach) },
    { icon: Wallet, label: "Rate / post", value: formatCurrency(creator.ratePerPost) },
  ];

  return (
    <div className="py-12 sm:py-16">
      <Container>
        <Link
          to={ROUTES.creators}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to creators
        </Link>

        <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <EntityAvatar name={creator.name} size="xl" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{creator.name}</h1>
                {creator.verified && <Badge variant="violet">Verified</Badge>}
                <Badge variant="outline">Rank #{creator.rank}</Badge>
              </div>
              <p className="mt-1 text-muted-foreground">{creator.handle}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {creator.categories.map((category) => (
                  <Badge key={category} variant="violet">
                    {category}
                  </Badge>
                ))}
              </div>
            </div>
          </div>

          <Button
            size="lg"
            variant={shortlisted ? "secondary" : "primary"}
            onClick={() => toggle(creator.slug)}
            className="w-full sm:w-auto"
          >
            <Bookmark className={cn("h-4 w-4", shortlisted && "fill-current")} />
            {shortlisted ? "Shortlisted" : "Add to shortlist"}
          </Button>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_320px]">
          <div className="flex flex-col gap-8">
            <Card className="p-6">
              <h2 className="text-lg font-semibold">About</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{creator.bio}</p>
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold">Recent content</h2>
              <div className="mt-4 flex flex-col gap-3">
                {creator.recentContent.map((content) => {
                  const Icon = PLATFORM_ICONS[content.platform];
                  return (
                    <div
                      key={content.id}
                      className="flex items-center gap-3 rounded-lg border border-border-subtle bg-surface p-3.5"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-muted-foreground">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{content.title}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(content.publishedAt)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                        <Eye className="h-3.5 w-3.5" />
                        {formatCompactNumber(content.views)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold">Campaign performance</h2>
              <div className="mt-4 flex flex-col gap-3">
                {creator.campaignHistory.map((record) => (
                  <div
                    key={record.projectSlug}
                    className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <Link
                      to={ROUTES.projectDetails(record.projectSlug)}
                      className="font-medium hover:text-accent-violet"
                    >
                      {record.projectName}
                    </Link>
                    <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                      <span>{formatCompactNumber(record.impressions)} impressions</span>
                      <span>{formatCompactNumber(record.clicks)} clicks</span>
                      <span>{formatCompactNumber(record.walletActions)} wallet actions</span>
                      <span className="font-semibold text-foreground">{formatCurrency(record.payout)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="flex flex-col gap-4">
            {STAT_TILES.map((tile) => (
              <Card key={tile.label} className="flex items-center justify-between p-5">
                <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
                  <tile.icon className="h-4 w-4" />
                  {tile.label}
                </span>
                <span className="text-lg font-semibold tabular-nums">{tile.value}</span>
              </Card>
            ))}

            <Card className="p-5">
              <p className="mb-2 text-xs text-muted-foreground">Platforms</p>
              <div className="flex flex-wrap gap-2">
                {creator.platforms.map((platform) => {
                  const Icon = PLATFORM_ICONS[platform];
                  return (
                    <span
                      key={platform}
                      className="flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-muted-foreground"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {platform}
                    </span>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>
      </Container>
    </div>
  );
}
