import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { UsageSeriesPoint } from "@shared/types";
import { formatCompact, formatNumber, formatUsd } from "@shared/quota";
import { cn } from "@/lib/utils";

export type UsageMetric = "tokens" | "cost" | "requests";

const METRIC_LABEL: Record<UsageMetric, string> = {
  tokens: "Tokens",
  cost: "Custo",
  requests: "Requisições",
};

function metricValue(point: UsageSeriesPoint, metric: UsageMetric): number {
  if (metric === "cost") return point.costUsd;
  if (metric === "requests") return point.requests;
  return point.totalTokens;
}

function formatMetric(value: number, metric: UsageMetric): string {
  if (metric === "cost") return formatUsd(value);
  if (metric === "requests") return formatNumber(value);
  return formatCompact(value);
}

interface ChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<{ payload?: UsageSeriesPoint }>;
  metric: UsageMetric;
}

function ChartTooltip({ active, payload, label, metric }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  return (
    <div className="min-w-[168px] rounded-xl border-2 border-line-strong bg-elevated px-3 py-2.5">
      <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-ink-faint">{label}</div>
      <div className="mt-1.5 flex items-baseline justify-between gap-4">
        <span className="text-[11px] text-ink-muted">{METRIC_LABEL[metric]}</span>
        <span className="text-[12px] font-bold text-ink tabular">{formatMetric(metricValue(point, metric), metric)}</span>
      </div>
      {metric !== "tokens" ? (
        <div className="mt-1 flex items-baseline justify-between gap-4 text-[10px]">
          <span className="text-ink-faint">Tokens</span>
          <span className="text-ink-muted tabular">{formatCompact(point.totalTokens)}</span>
        </div>
      ) : (
        <div className="mt-1 flex items-baseline justify-between gap-4 text-[10px]">
          <span className="text-ink-faint">Requisições</span>
          <span className="text-ink-muted tabular">{formatNumber(point.requests)}</span>
        </div>
      )}
      <div className="mt-1 flex items-baseline justify-between gap-4 text-[10px]">
        <span className="text-ink-faint">Custo</span>
        <span className="text-ink-muted tabular">{formatUsd(point.costUsd)}</span>
      </div>
    </div>
  );
}

export function UsageAreaChart({
  data,
  metric = "tokens",
  height = 260,
  className,
}: {
  data: UsageSeriesPoint[];
  metric?: UsageMetric;
  height?: number;
  className?: string;
}) {
  const color =
    metric === "cost"
      ? "var(--color-chart-2)"
      : metric === "requests"
        ? "var(--color-chart-3)"
        : "var(--color-chart-1)";
  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 6, left: -14, bottom: 0 }}>
          <CartesianGrid stroke="color-mix(in srgb, var(--color-ink) 9%, transparent)" strokeDasharray="2 6" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--color-ink-faint)", fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: "color-mix(in srgb, var(--color-ink) 12%, transparent)" }}
            minTickGap={26}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: "var(--color-ink-faint)", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={54}
            tickFormatter={(value: number) => (metric === "cost" ? formatUsd(value) : formatCompact(value))}
          />
          <Tooltip content={<ChartTooltip metric={metric} />} cursor={{ stroke: "color-mix(in srgb, var(--color-ink) 22%, transparent)", strokeWidth: 1 }} />
          <Area
            type="monotone"
            dataKey={(point: UsageSeriesPoint) => metricValue(point, metric)}
            stroke={color}
            strokeWidth={2.4}
            fill={color}
            fillOpacity={0.14}
            activeDot={{ r: 4, fill: color, stroke: "var(--color-surface)", strokeWidth: 2 }}
            animationDuration={650}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function UsageBarChart({
  data,
  metric = "tokens",
  height = 220,
  className,
}: {
  data: UsageSeriesPoint[];
  metric?: UsageMetric;
  height?: number;
  className?: string;
}) {
  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 6, left: -14, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid stroke="color-mix(in srgb, var(--color-ink) 9%, transparent)" strokeDasharray="2 6" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--color-ink-faint)", fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: "color-mix(in srgb, var(--color-ink) 12%, transparent)" }}
            minTickGap={26}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: "var(--color-ink-faint)", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={54}
            tickFormatter={(value: number) => (metric === "cost" ? formatUsd(value) : formatCompact(value))}
          />
          <Tooltip content={<ChartTooltip metric={metric} />} cursor={{ fill: "color-mix(in srgb, var(--color-ink) 7%, transparent)" }} />
          <Bar
            dataKey={(point: UsageSeriesPoint) => metricValue(point, metric)}
            fill={metric === "cost" ? "var(--color-chart-2)" : metric === "requests" ? "var(--color-chart-3)" : "var(--color-chart-1)"}
            radius={[4, 4, 0, 0]}
            maxBarSize={34}
            animationDuration={550}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Sparkline({
  data,
  metric = "tokens",
  className,
  height = 42,
}: {
  data: UsageSeriesPoint[];
  metric?: UsageMetric;
  className?: string;
  height?: number;
}) {
  const color = metric === "cost" ? "var(--color-chart-2)" : metric === "requests" ? "var(--color-chart-3)" : "var(--color-chart-1)";
  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
          <Area
            type="monotone"
            dataKey={(point: UsageSeriesPoint) => metricValue(point, metric)}
            stroke={color}
            strokeWidth={2}
            fill={color}
            fillOpacity={0.16}
            isAnimationActive={false}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
