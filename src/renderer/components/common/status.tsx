import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { badgeVariantForTone, dotToneClass } from "@/lib/tone";
import { RELIABILITY_DESCRIPTION, RELIABILITY_LABEL } from "@/lib/format";
import {
  QUOTA_STATE_META,
  RELIABILITY_TONE,
  type SemanticTone,
} from "@shared/semantics";
import type { QuotaState, Reliability } from "@shared/types";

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
    <Badge variant={badgeVariantForTone(RELIABILITY_TONE[reliability])} className={cn("gap-1", className)}>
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

export function StateBadge({ state, className }: { state: QuotaState; className?: string }) {
  const meta = QUOTA_STATE_META[state];
  return (
    <Badge variant={badgeVariantForTone(meta.tone)} className={className} dot>
      {meta.label}
    </Badge>
  );
}

export function StatusDot({
  tone,
  pulse,
  className,
}: {
  tone: SemanticTone;
  pulse?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", dotToneClass[tone], pulse && "live-dot", className)}
    />
  );
}

export function IconBadge({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span
      className={cn(
        "inline-grid h-9 w-9 place-items-center rounded-xl border border-line bg-panel text-ink-muted",
        className,
      )}
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}
