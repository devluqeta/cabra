import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { RELIABILITY_DESCRIPTION, RELIABILITY_LABEL, QUOTA_STATE_LABEL } from "@/lib/format";
import type { QuotaState, Reliability } from "@shared/types";

const reliabilityVariant: Record<Reliability, "success" | "info" | "warning" | "accent" | "neutral"> = {
  official: "success",
  header: "info",
  estimated: "warning",
  manual: "accent",
  unavailable: "neutral",
};

export function ReliabilityBadge({
  reliability,
  className,
  withTooltip = true,
}: {
  reliability: Reliability;
  className?: string;
  withTooltip?: boolean;
}) {
  const badge = (
    <Badge variant={reliabilityVariant[reliability]} className={cn("gap-1", className)}>
      {RELIABILITY_LABEL[reliability]}
    </Badge>
  );
  if (!withTooltip) return badge;
  return (
    <Tooltip content={RELIABILITY_DESCRIPTION[reliability]}>
      <span className="inline-flex cursor-help">{badge}</span>
    </Tooltip>
  );
}

const stateVariant: Record<QuotaState, "success" | "warning" | "danger" | "neutral"> = {
  healthy: "success",
  warning: "warning",
  critical: "danger",
  exhausted: "danger",
  unknown: "neutral",
};

export function StateBadge({ state, className }: { state: QuotaState; className?: string }) {
  return (
    <Badge variant={stateVariant[state]} className={className} dot>
      {QUOTA_STATE_LABEL[state]}
    </Badge>
  );
}

export function StatusDot({
  tone,
  pulse,
  className,
}: {
  tone: "success" | "warning" | "danger" | "info" | "neutral" | "accent";
  pulse?: boolean;
  className?: string;
}) {
  const color =
    tone === "success"
      ? "bg-success"
      : tone === "warning"
        ? "bg-warning"
        : tone === "danger"
          ? "bg-danger"
          : tone === "info"
            ? "bg-info"
            : tone === "accent"
              ? "bg-accent"
              : "bg-ink-faint";
  return <span className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", color, pulse && "live-dot", className)} />;
}

export function IconBadge({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span
      className={cn(
        "inline-grid h-8 w-8 place-items-center rounded-[9px] border border-line bg-white/[0.035] text-ink-muted",
        className,
      )}
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}
