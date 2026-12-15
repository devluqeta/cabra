import { ArrowUpRight, Layers, ShieldQuestion } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RadialGauge } from "@/components/charts/radial-gauge";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import { ReliabilityBadge } from "@/components/common/status";
import { LIMIT_TYPE_LABEL, formatLimitValue, providerPath } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProviderSummary, QuotaLimit } from "@shared/types";

/**
 * Deduplicates shared quotas so a single ring represents a quota that several
 * models share. Independent limits always get their own ring — percentages are
 * never combined across different limit types.
 */
function ringsForLimits(limits: QuotaLimit[]): QuotaLimit[] {
  const seen = new Set<string>();
  const out: QuotaLimit[] = [];
  for (const limit of limits) {
    const key = limit.shared ? `shared:${limit.type}:${limit.key}` : limit.key;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(limit);
  }
  return out.sort((a, b) => (b.percentUsed ?? -1) - (a.percentUsed ?? -1));
}

export function ProviderQuotaRings({ provider, onOpenQuotas }: { provider: ProviderSummary; onOpenQuotas?: () => void }) {
  const rings = ringsForLimits(provider.limits);
  if (!rings.length) return null;
  const primary = rings.length === 1 ? rings[0] : null;
  const secondary = primary ? [] : rings.slice(0, 6);
  const knownCount = rings.filter((limit) => limit.percentUsed !== undefined).length;

  return (
    <Card className="overflow-hidden">
      <CardContent className="pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <ProviderAvatar providerID={provider.id} name={provider.name} />
            <div className="min-w-0">
              <Link to={providerPath(provider.id)} className="group inline-flex items-center gap-1 truncate text-[13px] font-medium text-ink hover:text-accent-soft">
                <span className="truncate">{provider.name}</span>
                <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
              </Link>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-faint">
                <span>{rings.length} medidor(es)</span>
                {provider.sharedQuota ? (
                  <span className="inline-flex items-center gap-1">
                    · <Layers className="h-2.5 w-2.5" /> compartilhada
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <ReliabilityBadge reliability={provider.reliability} />
        </div>

        {primary ? (
          <div className="mt-5 flex flex-col items-center gap-2">
            <RadialGauge
              value={primary.percentUsed}
              state={primary.state}
              size={148}
              thickness={11}
              centerSub={LIMIT_TYPE_LABEL[primary.type]}
              onClick={onOpenQuotas}
              title={`${primary.label} — ${primary.percentUsed !== undefined ? `${primary.percentUsed.toFixed(1)}%` : "indisponível"}`}
            />
            <div className="text-center">
              <div className="text-[11px] font-medium text-ink-soft">{primary.label}</div>
              <div className="mt-0.5 text-[10px] text-ink-faint">
                {primary.used !== undefined ? formatLimitValue(primary.used, primary.unit) : "—"} de{" "}
                {primary.total !== undefined ? formatLimitValue(primary.total, primary.unit) : "—"}
              </div>
            </div>
          </div>
        ) : (
          <div className={cn("mt-5 grid gap-3", secondary.length >= 3 ? "grid-cols-3" : "grid-cols-2")}>
            {secondary.map((limit) => (
              <RadialGauge
                key={limit.key}
                value={limit.percentUsed}
                state={limit.state}
                size={92}
                thickness={8}
                label={LIMIT_TYPE_LABEL[limit.type]}
                onClick={onOpenQuotas}
                title={`${limit.label} — ${limit.percentUsed !== undefined ? `${limit.percentUsed.toFixed(1)}%` : "indisponível"}`}
              />
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-2.5 text-[10px]">
          <span className={cn("inline-flex items-center gap-1", knownCount ? "text-ink-faint" : "text-warning")}>
            {knownCount ? (
              <>
                {knownCount}/{rings.length} com percentual real
              </>
            ) : (
              <>
                <ShieldQuestion className="h-3 w-3" /> Sem percentual disponível
              </>
            )}
          </span>
          {onOpenQuotas ? (
            <button type="button" onClick={onOpenQuotas} className="text-ink-faint transition-colors hover:text-ink">
              Ver detalhes
            </button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function ProviderRingsGrid({ providers, onOpenQuotas }: { providers: ProviderSummary[]; onOpenQuotas?: () => void }) {
  const withLimits = providers.filter((provider) => provider.limits.length > 0);
  if (!withLimits.length) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {withLimits.map((provider) => (
        <ProviderQuotaRings key={provider.id} provider={provider} onOpenQuotas={onOpenQuotas} />
      ))}
    </div>
  );
}

export function SharedQuotaBadge({ limit }: { limit: QuotaLimit }) {
  if (!limit.shared) return null;
  return (
    <Badge variant="info" className="gap-1">
      <Layers className="h-2.5 w-2.5" /> cota compartilhada
    </Badge>
  );
}