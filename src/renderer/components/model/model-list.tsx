import { ArrowUpRight, Cpu } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { StateBadge } from "@/components/common/status";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import { EmptyStrip } from "@/components/common/feedback";
import { formatCompact, formatNumber, formatPercent, modelPath } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ModelSummary } from "@shared/types";

export function ModelList({
  models,
  showProvider = true,
  emptyTitle = "Nenhum modelo encontrado",
  emptyDescription,
  className,
}: {
  models: ModelSummary[];
  showProvider?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}) {
  if (!models.length) {
    return <EmptyStrip icon={Cpu} title={emptyTitle} description={emptyDescription} />;
  }
  return (
    <div className={cn("divide-y divide-line/60", className)}>
      {models.map((model) => (
        <Link
          key={model.key}
          to={modelPath(model.providerID, model.modelID)}
          className="group flex items-center gap-3 px-1 py-2.5 transition-colors hover:bg-white/[0.025]"
        >
          <ProviderAvatar providerID={model.providerID} name={model.providerName} size={showProvider ? "sm" : "md"} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-[12px] font-medium text-ink-soft group-hover:text-ink">{model.name}</span>
              {model.freeTier ? (
                <Badge variant="success" className="px-1.5 py-0 text-[8px] tracking-normal">
                  grátis
                </Badge>
              ) : null}
              {model.observed && !model.registered ? (
                <Badge variant="info" className="px-1.5 py-0 text-[8px] tracking-normal">
                  observado
                </Badge>
              ) : null}
              {model.status === "deprecated" ? (
                <Badge variant="warning" className="px-1.5 py-0 text-[8px] tracking-normal">
                  descontinuado
                </Badge>
              ) : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9px] text-ink-faint">
              {showProvider ? (
                <>
                  <span>{model.providerName}</span>
                  <span className="text-ink-faint/40">·</span>
                </>
              ) : null}
              <span className="max-w-[240px] truncate font-mono">{model.modelID}</span>
              {model.contextLimit ? (
                <>
                  <span className="text-ink-faint/40">·</span>
                  <span>{formatCompact(model.contextLimit)} contexto</span>
                </>
              ) : null}
            </div>
          </div>
          <div className="hidden text-right sm:block">
            <div className="text-[11px] text-ink-soft tabular">{formatCompact(model.usage.totalTokens)}</div>
            <div className="text-[9px] text-ink-faint tabular">{formatNumber(model.usage.requests)} req.</div>
          </div>
          <div className="hidden w-16 text-right md:block">
            <div className="text-[11px] text-ink-soft tabular">
              {model.quota[0]?.percentUsed !== undefined ? formatPercent(model.quota[0].percentUsed, 0) : "—"}
            </div>
            <div className="text-[9px] text-ink-faint">cota</div>
          </div>
          <StateBadge state={model.quotaState} className="hidden lg:inline-flex" />
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-faint opacity-0 transition-opacity group-hover:opacity-100" />
        </Link>
      ))}
    </div>
  );
}
