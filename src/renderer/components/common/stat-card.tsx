import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

const toneClass = {
  accent: "border-accent/40 bg-accent/12 text-accent",
  success: "border-success/35 bg-success/10 text-success",
  warning: "border-warning-fill/45 bg-warning-fill/14 text-warning",
  danger: "border-clay-fill/40 bg-clay-fill/12 text-danger",
  info: "border-line-strong bg-ink/[0.05] text-ink-soft",
  spark: "border-spark/45 bg-spark/12 text-spark-ink",
  neutral: "border-line bg-panel text-ink-muted",
} as const;

const topClass = {
  accent: "border-t-accent",
  success: "border-t-success",
  warning: "border-t-warning-fill",
  danger: "border-t-clay-fill",
  info: "border-t-info",
  spark: "border-t-spark",
  neutral: "border-t-line-strong",
} as const;

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
  loading,
  className,
  side,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: keyof typeof toneClass;
  loading?: boolean;
  className?: string;
  side?: string;
}) {
  return (
    <div className={cn("surface-card relative overflow-hidden border-t-2 px-4 py-3.5 sm:px-5", topClass[tone], className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-[10px] font-bold uppercase tracking-[0.1em] text-ink-muted">{label}</div>
          {loading ? (
            <Skeleton className="mt-2.5 h-6 w-24" />
          ) : (
            <div className="mt-1.5 truncate font-display text-[22px] font-extrabold leading-none tracking-[-0.02em] text-ink tabular sm:text-[24px]">
              {value}
            </div>
          )}
          {hint ? <div className="mt-1.5 truncate text-[11px] text-ink-muted">{hint}</div> : null}
        </div>
        {Icon ? (
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl border", toneClass[tone])}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        ) : null}
      </div>
      {side ? <div className="mt-2.5 border-t border-line pt-2 text-[11px] text-ink-faint">{side}</div> : null}
    </div>
  );
}
