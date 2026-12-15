import { ArrowUpRight, KeyRound, Layers, ShieldAlert, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import { ReliabilityBadge, StateBadge, StatusDot } from "@/components/common/status";
import { CONNECTION_LABEL, formatCompact, formatNumber, formatPercent, formatUsd, providerPath, reliabilityTone } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProviderSummary, Reliability } from "@shared/types";

const connectionTone: Record<ProviderSummary["connection"], "success" | "warning" | "danger" | "neutral" | "info"> = {
  connected: "success",
  observed: "info",
  detected: "neutral",
  error: "danger",
  disabled: "neutral",
};

export function ProviderCard({
  provider,
  onToggleMonitoring,
  monitoringBusy,
}: {
  provider: ProviderSummary;
  onToggleMonitoring: (enabled: boolean) => void;
  monitoringBusy?: boolean;
}) {
  const topLimits = [...provider.limits].sort((a, b) => (b.percentUsed ?? -1) - (a.percentUsed ?? -1)).slice(0, 2);
  const hasErrors = provider.errors.length > 0;
  return (
    <div className="surface-card surface-card-hover group flex flex-col overflow-hidden">
      <div className="flex items-start gap-3 p-4 pb-3">
        <ProviderAvatar providerID={provider.id} name={provider.name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link
                to={providerPath(provider.id)}
                className="block truncate font-display text-[14px] font-semibold tracking-[-0.01em] text-ink hover:text-accent-soft"
              >
                {provider.name}
              </Link>
              <div className="mt-0.5 truncate text-[10px] text-ink-faint">
                {provider.adapterName}
                {provider.package ? ` · ${provider.package}` : ""}
              </div>
            </div>
            <StateBadge state={provider.quotaState} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-ink-faint">
            <span className="inline-flex items-center gap-1.5">
              <StatusDot tone={connectionTone[provider.connection]} pulse={provider.connection === "connected" && provider.monitoring} />
              <span className={connectionTone[provider.connection] === "success" ? "text-success" : "text-ink-muted"}>
                {CONNECTION_LABEL[provider.connection]}
              </span>
            </span>
            <span className="text-ink-faint/40">·</span>
            <span>{provider.modelCount} modelos</span>
            {provider.sharedQuota ? (
              <>
                <span className="text-ink-faint/40">·</span>
                <span className="inline-flex items-center gap-1">
                  <Layers className="h-2.5 w-2.5" />
                  cota compartilhada
                </span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-px border-y border-line/70 bg-line/40">
        <Cell label="Hoje · tokens" value={formatCompact(provider.usageToday.totalTokens)} />
        <Cell label="Requisições" value={formatNumber(provider.usageToday.requests)} />
        <Cell label="Custo" value={formatUsd(provider.usageToday.costUsd)} />
      </div>

      <div className="flex-1 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9px] font-semibold uppercase tracking-[0.11em] text-ink-faint">Cotas conhecidas</span>
          <span className="text-[9px] text-ink-faint">{provider.limits.length}</span>
        </div>
        {topLimits.length ? (
          <div className="mt-2 space-y-1.5">
            {topLimits.map((limit) => (
              <div key={limit.key} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[10px] text-ink-muted">{limit.label}</span>
                <ReliabilityBadge reliability={limit.reliability} withTooltip={false} className="hidden px-1.5 py-0 text-[8px] sm:inline-flex" />
                <span
                  className={cn(
                    "shrink-0 text-[10px] tabular",
                    limit.state === "healthy"
                      ? "text-ink-soft"
                      : limit.state === "warning"
                        ? "text-warning"
                        : limit.state === "critical" || limit.state === "exhausted"
                          ? "text-danger"
                          : "text-ink-faint",
                  )}
                >
                  {limit.percentUsed !== undefined ? formatPercent(limit.percentUsed, 1) : "—"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <Tooltip content="Nenhuma cota automática foi declarada para este provedor. O uso observado continua disponível.">
            <div className="mt-2 flex items-center gap-1.5 text-[10px] text-ink-faint">
              <ShieldAlert className="h-3 w-3 shrink-0" />
              Quota não disponível para consulta automática
            </div>
          </Tooltip>
        )}
        {provider.notes.length ? (
          <p className="mt-2 line-clamp-2 text-[10px] leading-relaxed text-ink-faint">{provider.notes[0]}</p>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line/70 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Tooltip content={provider.credential.linked ? `Credencial ${provider.credential.source === "opencode" ? "copiada do OpenCode" : "manual"} · ${provider.credential.masked ?? "protegida"}` : "Nenhuma credencial vinculada"}>
            <span className={cn("inline-flex items-center gap-1 text-[9px]", provider.credential.linked ? "text-ink-muted" : provider.credentialMissing ? "text-warning" : "text-ink-faint")}>
              <KeyRound className="h-3 w-3" />
              {provider.credential.linked ? provider.credential.masked ?? "vinculada" : provider.credentialMissing ? "sem credencial" : "não requer"}
            </span>
          </Tooltip>
          {hasErrors ? (
            <Tooltip content={provider.errors[0]?.message ?? "Erro de provedor"}>
              <span className="inline-flex items-center gap-1 text-[9px] text-danger">
                <ShieldAlert className="h-3 w-3" />
                erro
              </span>
            </Tooltip>
          ) : null}
          {provider.freeModelIDs.length ? (
            <Tooltip content={`${provider.freeModelIDs.length} modelos gratuitos identificados`}>
              <span className="inline-flex items-center gap-1 text-[9px] text-success">
                <Wallet className="h-3 w-3" />
                {provider.freeModelIDs.length}
              </span>
            </Tooltip>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Tooltip content={provider.monitoring ? "Desativar monitoramento deste provedor" : "Ativar monitoramento deste provedor"}>
            <span className="inline-flex items-center gap-1.5">
              <span className="hidden text-[9px] text-ink-faint sm:inline">monitorar</span>
              <Switch
                checked={provider.monitoring}
                disabled={monitoringBusy}
                onCheckedChange={onToggleMonitoring}
                aria-label={`Monitorar ${provider.name}`}
              />
            </span>
          </Tooltip>
          <Link
            to={providerPath(provider.id)}
            aria-label={`Abrir ${provider.name}`}
            className="grid h-7 w-7 place-items-center rounded-md text-ink-faint transition-colors hover:bg-white/[0.05] hover:text-ink"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#0b0d12] px-3 py-2">
      <div className="text-[8px] uppercase tracking-[0.09em] text-ink-faint">{label}</div>
      <div className="mt-0.5 truncate text-[11px] font-medium text-ink-soft tabular">{value}</div>
    </div>
  );
}

export function ReliabilityLegend() {
  const items: Array<{ key: Reliability; label: string }> = [
    { key: "official", label: "Oficial" },
    { key: "header", label: "Cabeçalho" },
    { key: "estimated", label: "Estimado" },
    { key: "manual", label: "Manual" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-3 text-[9px] text-ink-faint">
      {items.map((item) => (
        <span key={item.key} className="inline-flex items-center gap-1.5">
          <span className={cn("inline-flex rounded-full border px-1.5 py-0 text-[8px] font-semibold uppercase tracking-wide", reliabilityTone(item.key))}>
            {item.label}
          </span>
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <Badge variant="neutral" className="px-1.5 py-0 text-[8px]">
          Indisponível
        </Badge>
        <span>sem valor presumido</span>
      </span>
    </div>
  );
}
