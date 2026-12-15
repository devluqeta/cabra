import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

const toneClass = {
  accent: "text-accent-soft",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
  neutral: "text-ink-muted",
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
    <div className={cn("surface-card group relative overflow-hidden px-4 py-3.5 sm:px-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-[10px] font-semibold uppercase tracking-[0.11em] text-ink-faint">{label}</div>
          {loading ? (
            <Skeleton className="mt-2.5 h-6 w-24" />
          ) : (
            <div className="mt-1.5 truncate font-display text-[22px] font-semibold leading-none tracking-[-0.02em] text-ink tabular sm:text-[24px]">
              {value}
            </div>
          )}
          {hint ? <div className="mt-1.5 truncate text-[11px] text-ink-muted">{hint}</div> : null}
        </div>
        {Icon ? (
          <span
            className={cn(
              "grid h-8 w-8 shrink-0 place-items-center rounded-[9px] border border-line bg-white/[0.025] transition-colors group-hover:border-line-strong",
              toneClass[tone],
            )}
          >
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      {side ? <div className="mt-2.5 border-t border-line/60 pt-2 text-[11px] text-ink-faint">{side}</div> : null}
    </div>
  );
}
