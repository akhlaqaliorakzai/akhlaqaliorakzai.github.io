import { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { PageLoader } from "@/components/shared/page-loader";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { creatorProfileService } from "@/services/creator-profile.service";
import { CAMPAIGN_PLATFORM_META } from "@/constants/campaign-platforms";
import { SocialAccountStatusBadge } from "@/features/social/components/social-account-status-badge";
import { MetricsTrendChart } from "@/features/social/components/metrics-trend-chart";
import { formatDate } from "@/utils/format";
import type { LatestMetricsEntry, SocialMetricSubmission } from "@/types/social";

export default function CreatorAnalyticsPage() {
  const [metrics, setMetrics] = useState<LatestMetricsEntry[] | null>(null);
  const [history, setHistory] = useState<Record<string, SocialMetricSubmission[]>>({});

  useEffect(() => {
    let active = true;
    creatorProfileService.getLatestMetrics().then(async (entries) => {
      if (!active) return;
      setMetrics(entries);

      const withApproved = entries.filter((e) => e.latestApproved);
      const results = await Promise.all(
        withApproved.map((e) => creatorProfileService.listMetricSubmissions(e.platform)),
      );
      if (!active) return;

      const map: Record<string, SocialMetricSubmission[]> = {};
      withApproved.forEach((e, i) => {
        map[e.platform] = results[i].filter((s) => s.status === "APPROVED").reverse();
      });
      setHistory(map);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!metrics) return <PageLoader />;

  const withStats = metrics.filter((m) => m.latestApproved);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Only statistics you've submitted and an admin has reviewed appear here — nothing is
          fetched automatically from any platform (see docs/SOCIAL_AUTH_AND_ANALYTICS.md for why).
        </p>
      </div>

      {withStats.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No reviewed statistics yet"
          description="Add a social profile and submit your stats from the Profile page — once an admin reviews them, they'll show up here."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {withStats.map((entry) => {
            const meta = CAMPAIGN_PLATFORM_META[entry.platform];
            const Icon = meta.icon;
            const latest = entry.latestApproved;
            if (!latest) return null;
            const trend = history[entry.platform] ?? [];
            const trendPoints = trend
              .filter((s): s is typeof s & { followerCount: number } => s.followerCount !== null)
              .map((s) => ({ date: s.createdAt, value: s.followerCount }));

            return (
              <Card key={entry.platform} className="flex flex-col gap-4 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{meta.label}</span>
                  </div>
                  <SocialAccountStatusBadge status={entry.status} />
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-lg font-semibold">{latest.followerCount?.toLocaleString() ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">Followers</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold">{latest.followingCount?.toLocaleString() ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">Following</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold">{latest.postCount?.toLocaleString() ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">Posts</p>
                  </div>
                </div>

                {trendPoints.length >= 2 ? (
                  <MetricsTrendChart points={trendPoints} />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Not enough reviewed history yet for a trend chart.
                  </p>
                )}

                <p className="text-xs text-muted-foreground">
                  Self-reported &middot; last updated {formatDate(latest.reviewedAt ?? latest.createdAt)}
                </p>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
