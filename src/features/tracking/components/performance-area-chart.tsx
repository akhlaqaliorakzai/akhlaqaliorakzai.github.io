import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PerformanceDataPoint } from "@/types";
import { formatCompactNumber } from "@/utils/format";

interface PerformanceAreaChartProps {
  data: PerformanceDataPoint[];
  metric: keyof Omit<PerformanceDataPoint, "date">;
  height?: number;
}

const METRIC_COLOR: Record<string, string> = {
  impressions: "var(--color-accent-violet)",
  clicks: "var(--color-accent-blue)",
  walletActions: "var(--color-accent-fuchsia)",
};

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number; name: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 font-medium text-foreground">{label}</p>
      <p className="text-muted-foreground">{formatCompactNumber(payload[0].value)}</p>
    </div>
  );
}

export function PerformanceAreaChart({ data, metric, height = 260 }: PerformanceAreaChartProps) {
  const color = METRIC_COLOR[metric] ?? "var(--color-accent-violet)";

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id={`fill-${metric}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.45} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--color-border-subtle)" vertical={false} />
        <XAxis
          dataKey="date"
          tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          tickFormatter={(value: number) => formatCompactNumber(value)}
          width={44}
        />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--color-border)" }} />
        <Area
          type="monotone"
          dataKey={metric}
          stroke={color}
          strokeWidth={2}
          fill={`url(#fill-${metric})`}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
