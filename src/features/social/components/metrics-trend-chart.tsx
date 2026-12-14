import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompactNumber, formatShortDate } from "@/utils/format";

interface MetricsTrendChartProps {
  points: { date: string; value: number }[];
}

/**
 * Deliberately separate from features/tracking/components/performance-area-chart.tsx
 * — that component's `metric` prop is a fixed union of campaign metric
 * names (impressions/clicks/walletActions); this one plots a single
 * generic series (follower count over real, admin-approved submission
 * dates) and has no notion of campaigns at all.
 */
export function MetricsTrendChart({ points }: MetricsTrendChartProps) {
  const data = points.map((p) => ({ date: formatShortDate(p.date), value: p.value }));

  return (
    <ResponsiveContainer width="100%" height={140}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="fill-social-metric" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent-violet)" stopOpacity={0.45} />
            <stop offset="100%" stopColor="var(--color-accent-violet)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--color-border-subtle)" vertical={false} />
        <XAxis
          dataKey="date"
          tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          tickFormatter={(value: number) => formatCompactNumber(value)}
          width={44}
        />
        <Tooltip formatter={(value: number) => formatCompactNumber(value)} />
        <Area type="monotone" dataKey="value" stroke="var(--color-accent-violet)" strokeWidth={2} fill="url(#fill-social-metric)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}
