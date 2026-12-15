import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Gauge, RefreshCw, Search, ShieldAlert, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/common/page-header";
import { EmptyStrip, ErrorNotice } from "@/components/common/feedback";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import { QuotaInspector, QuotaMeter } from "@/components/quota/quota-meter";
import { useProviders, useQuotas } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { LIMIT_TYPE_LABEL, formatNumber, providerPath } from "@/lib/format";
import { cn, errorMessage } from "@/lib/utils";
import type { QuotaLimit, Reliability, QuotaState } from "@shared/types";

const RELIABILITY_OPTIONS: Array<{ value: Reliability; label: string }> = [
  { value: "official", label: "Oficial" },
  { value: "header", label: "Cabeçalho" },
  { value: "estimated", label: "Estimado" },
  { value: "manual", label: "Manual" },
  { value: "unavailable", label: "Indisponível" },
];

const STATE_OPTIONS: Array<{ value: QuotaState; label: string }> = [
  { value: "healthy", label: "Saudável" },
  { value: "warning", label: "Atenção" },
  { value: "critical", label: "Crítico" },
  { value: "exhausted", label: "Esgotado" },
  { value: "unknown", label: "Não informado" },
];

const RELIABILITY_BADGE: Record<Reliability, string> = {
  official: "border-success/45 bg-success/12 text-success",
  header: "border-info/45 bg-info/12 text-info",
  estimated: "border-warning-fill/70 bg-warning-fill/20 text-warning",
  manual: "border-spark/50 bg-spark/14 text-spark-ink",
  unavailable: "border-line bg-panel text-ink-faint",
};

export function QuotasPage() {
  const [params, setParams] = useSearchParams();
  const reliabilityParam = params.get("reliability") as Reliability | null;
  const reliability = RELIABILITY_OPTIONS.some((option) => option.value === reliabilityParam) ? reliabilityParam : null;
  const [stateFilter, setStateFilter] = useState<QuotaState | "">("");
  const [providerFilter, setProviderFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [search, setSearch] = useState("");
  const [inspected, setInspected] = useState<QuotaLimit | null>(null);
  const { data, isLoading, isError, error, refetch } = useQuotas();
  const { data: providers } = useProviders();
  const { run, pendingKey } = useAsyncAction();

  const limits = data ?? [];

  const counts = useMemo(
    () => ({
      total: limits.length,
      official: limits.filter((limit) => limit.reliability === "official").length,
      header: limits.filter((limit) => limit.reliability === "header").length,
      estimated: limits.filter((limit) => limit.reliability === "estimated").length,
      manual: limits.filter((limit) => limit.reliability === "manual").length,
      unavailable: limits.filter((limit) => limit.reliability === "unavailable").length,
      attention: limits.filter((limit) => limit.state === "warning" || limit.state === "critical" || limit.state === "exhausted").length,
    }),
    [limits],
  );

  const types = useMemo(() => {
    const unique = new Set(limits.map((limit) => limit.type));
    return [...unique].sort();
  }, [limits]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return limits.filter((limit) => {
      if (reliability && limit.reliability !== reliability) return false;
      if (stateFilter && limit.state !== stateFilter) return false;
      if (providerFilter && limit.providerID !== providerFilter) return false;
      if (typeFilter && limit.type !== typeFilter) return false;
      if (!term) return true;
      return (
        limit.label.toLowerCase().includes(term) ||
        limit.providerName.toLowerCase().includes(term) ||
        (limit.modelName ?? "").toLowerCase().includes(term) ||
        (limit.modelID ?? "").toLowerCase().includes(term) ||
        limit.type.toLowerCase().includes(term)
      );
    });
  }, [limits, providerFilter, reliability, search, stateFilter, typeFilter]);

  const groups = useMemo(() => {
    const map = new Map<string, { providerName: string; limits: QuotaLimit[] }>();
    for (const limit of filtered) {
      const group = map.get(limit.providerID) ?? { providerName: limit.providerName, limits: [] };
      group.limits.push(limit);
      map.set(limit.providerID, group);
    }
    for (const group of map.values()) {
      group.limits.sort((a, b) => (b.percentUsed ?? -1) - (a.percentUsed ?? -1));
    }
    return [...map.entries()].sort((a, b) => a[1].providerName.localeCompare(b[1].providerName, "pt-BR"));
  }, [filtered]);

  const providersWithoutLimits = useMemo(() => {
    if (!providers) return [];
    const term = search.trim().toLowerCase();
    return providers.filter(
      (provider) =>
        provider.limits.length === 0 &&
        !limits.some((limit) => limit.providerID === provider.id) &&
        (!providerFilter || provider.id === providerFilter) &&
        (!term || provider.name.toLowerCase().includes(term) || provider.id.toLowerCase().includes(term)),
    );
  }, [limits, providerFilter, providers, search]);

  const providerOptions = providers ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Medidores independentes"
        title="Cotas"
        subtitle="Cada cota é exibida separadamente, com a fonte, o horário de observação e o nível de confiabilidade. Percentuais nunca são combinados ou presumidos."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/settings#alertas">
                Configurar alertas
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button variant="primary" onClick={() => void run("sync", () => api.syncNow())} loading={pendingKey === "sync"}>
              <RefreshCw className="h-3.5 w-3.5" />
              Sincronizar
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard label="Cotas monitoradas" value={counts.total} icon={Gauge} />
        <SummaryCard label="Oficiais + cabeçalho" value={counts.official + counts.header} tone="success" hint={`${counts.official} oficiais · ${counts.header} cabeçalho`} />
        <SummaryCard label="Estimadas + manuais" value={counts.estimated + counts.manual} tone="warning" hint={`${counts.estimated} estimadas · ${counts.manual} manuais`} />
        <SummaryCard
          label="Em atenção"
          value={counts.attention}
          tone={counts.attention ? "danger" : "neutral"}
          hint={`${counts.unavailable} sem valor oficial`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setParams({}, { replace: true })}
          className={cn(
            "h-7 rounded-full border px-3 text-[11px] font-medium transition-colors",
            !reliability ? "border-accent/30 bg-accent/10 text-accent-soft" : "border-transparent text-ink-muted hover:bg-ink/[0.04]",
          )}
        >
          Todas
        </button>
        {RELIABILITY_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setParams(option.value === "official" ? {} : { reliability: option.value }, { replace: true })}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors",
              reliability === option.value
                ? "border-accent/30 bg-accent/10 text-accent-soft"
                : "border-transparent text-ink-muted hover:bg-ink/[0.04]",
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", option.value === "official" ? "bg-success" : option.value === "header" ? "bg-info" : option.value === "estimated" ? "bg-warning" : option.value === "manual" ? "bg-accent" : "bg-ink-faint")} />
            {option.label}
            <span className="text-[9px] text-ink-faint">{counts[option.value]}</span>
          </button>
        ))}
      </div>

      <div className="surface-card flex flex-col gap-2 p-3 lg:flex-row lg:items-center">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por cota, provedor, modelo ou tipo…"
            className="h-8 pl-8 text-[12px]"
            aria-label="Buscar cota"
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select
            value={providerFilter}
            onChange={(event) => setProviderFilter(event.target.value)}
            className="h-8 min-w-[160px] text-[12px]"
            aria-label="Filtrar por provedor"
          >
            <option value="">Todos os provedores</option>
            {providerOptions.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.name}
              </option>
            ))}
          </Select>
          <Select
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            className="h-8 min-w-[140px] text-[12px]"
            aria-label="Filtrar por tipo"
          >
            <option value="">Todos os tipos</option>
            {types.map((type) => (
              <option key={type} value={type}>
                {LIMIT_TYPE_LABEL[type]}
              </option>
            ))}
          </Select>
          <Select
            value={stateFilter}
            onChange={(event) => setStateFilter(event.target.value as QuotaState | "")}
            className="h-8 min-w-[150px] text-[12px]"
            aria-label="Filtrar por estado"
          >
            <option value="">Todos os estados</option>
            {STATE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {isError && !data ? (
        <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading && !data ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="surface-card p-4">
              <div className="flex justify-between">
                <Skeleton className="h-2.5 w-28" />
                <Skeleton className="h-2.5 w-16" />
              </div>
              <Skeleton className="mt-4 h-6 w-16" />
              <Skeleton className="mt-3 h-1.5 w-full" />
              <Skeleton className="mt-3 h-2 w-2/3" />
            </div>
          ))}
        </div>
      ) : groups.length ? (
        <div className="space-y-5">
          {groups.map(([providerID, group]) => (
            <section key={providerID}>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ProviderAvatar providerID={providerID} name={group.providerName} size="sm" />
                  <Link to={providerPath(providerID)} className="truncate text-[12px] font-medium text-ink-soft hover:text-ink">
                    {group.providerName}
                  </Link>
                  <Badge variant="outline" className="px-1.5 py-0 text-[8px]">
                    {group.limits.length} {group.limits.length === 1 ? "medidor" : "medidores"}
                  </Badge>
                </div>
                <Link to={providerPath(providerID)} className="text-[10px] text-ink-faint hover:text-ink-soft">
                  abrir provedor
                </Link>
              </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {group.limits.map((limit) => (
                  <QuotaMeter key={limit.key} limit={limit} onSelect={setInspected} showProvider={false} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyStrip
            icon={Sparkles}
            title={limits.length ? "Nenhuma cota corresponde aos filtros" : "Nenhuma cota automática disponível"}
            description={
              limits.length
                ? "Ajuste a confiabilidade, o estado, o provedor ou a busca."
                : "Nenhum provedor declarou cota por endpoint ou cabeçalho até agora. O uso observado continua disponível em Uso e Modelos."
            }
            action={
              limits.length ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setParams({}, { replace: true });
                    setStateFilter("");
                    setProviderFilter("");
                    setTypeFilter("");
                    setSearch("");
                  }}
                >
                  Limpar filtros
                </Button>
              ) : null
            }
          />
        </Card>
      )}

      {providersWithoutLimits.length ? (
        <section>
          <div className="mb-2.5 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-ink-faint" />
            <h2 className="font-display text-[14px] font-semibold text-ink">Sem cota automática</h2>
            <Badge variant="neutral" className="px-1.5 py-0 text-[8px]">
              {providersWithoutLimits.length}
            </Badge>
          </div>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {providersWithoutLimits.map((provider) => (
              <Link
                key={provider.id}
                to={`${providerPath(provider.id)}?tab=settings`}
                className="surface-card surface-card-hover flex items-center gap-3 p-3.5"
              >
                <ProviderAvatar providerID={provider.id} name={provider.name} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium text-ink-soft">{provider.name}</div>
                  <div className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">
                    Quota não disponível para consulta automática. Você pode configurar um limite manual ou adaptador genérico.
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-faint" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="rounded-xl border border-line/70 bg-ink/[0.015] px-4 py-3 text-[10px] leading-relaxed text-ink-faint">
        <span className="font-medium text-ink-muted">Como ler esta página:</span> OFICIAL significa que o valor veio de um endpoint do provedor;
        CABEÇALHO, de cabeçalhos reais de resposta; ESTIMADO, de uso observado combinado a um limite informado; MANUAL, de um limite digitado por você;
        INDISPONÍVEL, quando não há fonte automática. Um medidor sem percentual nunca é tratado como 100% disponível.
      </div>

      <QuotaInspector limit={inspected} open={Boolean(inspected)} onOpenChange={(open) => !open && setInspected(null)} />
    </div>
  );
}

function SummaryCard({
  label,
  value,
  hint,
  tone = "neutral",
  icon: Icon,
}: {
  label: string;
  value: number;
  hint?: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "accent";
  icon?: typeof Gauge;
}) {
  const toneClass =
    tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : tone === "danger" ? "text-danger" : tone === "accent" ? "text-accent-soft" : "text-ink";
  const topClass =
    tone === "success" ? "border-t-success" : tone === "warning" ? "border-t-warning-fill" : tone === "danger" ? "border-t-clay-fill" : tone === "accent" ? "border-t-accent" : "border-t-line-strong";
  return (
    <div className={cn("surface-card border-t-4 px-4 py-3", topClass)}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[9px] font-bold uppercase tracking-[0.1em] text-ink-muted">{label}</div>
          <div className={cn("mt-1 font-display text-[20px] font-extrabold tabular", toneClass)}>{formatNumber(value)}</div>
          {hint ? <div className="mt-0.5 text-[9px] text-ink-faint">{hint}</div> : null}
        </div>
        {Icon ? <Icon className={cn("h-4 w-4", toneClass)} /> : null}
      </div>
    </div>
  );
}
