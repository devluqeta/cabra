import { useId } from "react";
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
    <div className="min-w-[168px] rounded-[10px] border border-line-strong bg-[#141821]/95 px-3 py-2.5 shadow-2xl shadow-black/60 backdrop-blur">
      <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-faint">{label}</div>
      <div className="mt-1.5 flex items-baseline justify-between gap-4">
        <span className="text-[11px] text-ink-muted">{METRIC_LABEL[metric]}</span>
        <span className="text-[12px] font-semibold text-ink tabular">{formatMetric(metricValue(point, metric), metric)}</span>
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
  const rawId = useId();
  const id = `usage-gradient-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const color = metric === "cost" ? "#42dda0" : metric === "requests" ? "#69a6ff" : "#8b7bff";
  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 6, left: -14, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.32} />
              <stop offset="55%" stopColor={color} stopOpacity={0.1} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="2 6" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "#686f82", fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: "rgba(255,255,255,0.06)" }}
            minTickGap={26}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: "#686f82", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={54}
            tickFormatter={(value: number) => (metric === "cost" ? formatUsd(value) : formatCompact(value))}
          />
          <Tooltip content={<ChartTooltip metric={metric} />} cursor={{ stroke: "rgba(255,255,255,0.12)", strokeWidth: 1 }} />
          <Area
            type="monotone"
            dataKey={(point: UsageSeriesPoint) => metricValue(point, metric)}
            stroke={color}
            strokeWidth={1.8}
            fill={`url(#${id})`}
            activeDot={{ r: 3.5, fill: color, stroke: "#0a0b0f", strokeWidth: 2 }}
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
          <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="2 6" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "#686f82", fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: "rgba(255,255,255,0.06)" }}
            minTickGap={26}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: "#686f82", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={54}
            tickFormatter={(value: number) => (metric === "cost" ? formatUsd(value) : formatCompact(value))}
          />
          <Tooltip content={<ChartTooltip metric={metric} />} cursor={{ fill: "rgba(255,255,255,0.035)" }} />
          <Bar
            dataKey={(point: UsageSeriesPoint) => metricValue(point, metric)}
            fill="rgba(139,123,255,0.62)"
            radius={[3, 3, 0, 0]}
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
  const rawId = useId();
  const id = `spark-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const color = metric === "cost" ? "#42dda0" : "#8b7bff";
  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey={(point: UsageSeriesPoint) => metricValue(point, metric)}
            stroke={color}
            strokeWidth={1.4}
            fill={`url(#${id})`}
            isAnimationActive={false}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
