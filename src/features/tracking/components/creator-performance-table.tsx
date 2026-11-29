import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { ROUTES } from "@/constants/routes";
import { DELIVERABLE_STATUS_META } from "@/constants/status";
import type { CampaignCreatorPerformance } from "@/types";
import { formatCompactNumber, formatCurrency } from "@/utils/format";

export function CreatorPerformanceTable({ rows }: { rows: CampaignCreatorPerformance[] }) {
  const ranked = [...rows].sort((a, b) => b.impressions - a.impressions);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-border-subtle text-left text-xs text-muted-foreground">
            <th className="py-3 pr-4 font-medium">#</th>
            <th className="py-3 pr-4 font-medium">Creator</th>
            <th className="py-3 pr-4 font-medium">Impressions</th>
            <th className="py-3 pr-4 font-medium">Clicks</th>
            <th className="py-3 pr-4 font-medium">Wallet actions</th>
            <th className="py-3 pr-4 font-medium">Status</th>
            <th className="py-3 pr-0 text-right font-medium">Payout</th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((row, index) => {
            const statusMeta = DELIVERABLE_STATUS_META[row.deliverableStatus];
            return (
              <tr key={row.creatorSlug} className="border-b border-border-subtle last:border-0">
                <td className="py-3.5 pr-4 text-muted-foreground">{index + 1}</td>
                <td className="py-3.5 pr-4">
                  <Link to={ROUTES.creatorDetails(row.creatorSlug)} className="font-medium hover:text-accent-violet">
                    {row.creatorName}
                  </Link>
                </td>
                <td className="py-3.5 pr-4 tabular-nums">{formatCompactNumber(row.impressions)}</td>
                <td className="py-3.5 pr-4 tabular-nums">{formatCompactNumber(row.clicks)}</td>
                <td className="py-3.5 pr-4 tabular-nums">{formatCompactNumber(row.walletActions)}</td>
                <td className="py-3.5 pr-4">
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                </td>
                <td className="py-3.5 pr-0 text-right font-semibold tabular-nums">
                  {formatCurrency(row.payout)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
