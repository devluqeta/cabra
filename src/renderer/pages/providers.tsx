import { useMemo, useState } from "react";
import { Boxes, RefreshCw, Search, ShieldAlert, Sparkles, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/common/page-header";
import { ErrorNotice, EmptyStrip } from "@/components/common/feedback";
import { ProviderCard, ReliabilityLegend } from "@/components/provider/provider-card";
import { useProviders } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/utils";
import { cn } from "@/lib/utils";
import type { ProviderSummary } from "@shared/types";

type Filter = "all" | "connected" | "attention" | "observed" | "disabled";

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "connected", label: "Conectados" },
  { key: "attention", label: "Atenção" },
  { key: "observed", label: "Observados" },
  { key: "disabled", label: "Desativados" },
];

function needsAttention(provider: ProviderSummary): boolean {
  return (
    provider.connection === "error" ||
    provider.errors.length > 0 ||
    provider.credentialMissing ||
    provider.quotaState === "warning" ||
    provider.quotaState === "critical" ||
    provider.quotaState === "exhausted"
  );
}

export function ProvidersPage() {
  const { data, isLoading, isError, error, refetch } = useProviders();
  const { run, pendingKey } = useAsyncAction();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [adapter, setAdapter] = useState("all");

  const providers = data ?? [];
  const adapters = useMemo(() => {
    const unique = new Map<string, string>();
    for (const provider of providers) unique.set(provider.adapterID, provider.adapterName);
    return [...unique.entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [providers]);

  const counts = useMemo(
    () => ({
      all: providers.length,
      connected: providers.filter((provider) => provider.connection === "connected" || provider.connection === "observed").length,
      attention: providers.filter(needsAttention).length,
      observed: providers.filter((provider) => provider.observedOnly).length,
      disabled: providers.filter((provider) => !provider.monitoring).length,
    }),
    [providers],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return providers
      .filter((provider) => {
        if (filter === "connected" && !(provider.connection === "connected" || provider.connection === "observed")) return false;
        if (filter === "attention" && !needsAttention(provider)) return false;
        if (filter === "observed" && !provider.observedOnly) return false;
        if (filter === "disabled" && provider.monitoring) return false;
        if (adapter !== "all" && provider.adapterID !== adapter) return false;
        if (!term) return true;
        return (
          provider.name.toLowerCase().includes(term) ||
          provider.id.toLowerCase().includes(term) ||
          provider.adapterName.toLowerCase().includes(term)
        );
      })
      .sort(
        (a, b) =>
          Number(b.monitoring) - Number(a.monitoring) ||
          b.usageToday.totalTokens - a.usageToday.totalTokens ||
          a.name.localeCompare(b.name, "pt-BR"),
      );
  }, [adapter, filter, providers, search]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Integrações reais"
        title="Provedores"
        subtitle="Cada provedor detectado no OpenCode é exibido com seu adaptador real de cota. Provedores sem endpoint oficial permanecem como observados — nunca recebem percentuais inventados."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => void run("rediscover", () => api.rediscover())}
              loading={pendingKey === "rediscover"}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Redescobrir
            </Button>
            <Button
              variant="primary"
              onClick={() => void run("sync", () => api.syncNow())}
              loading={pendingKey === "sync"}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sincronizar cotas
            </Button>
          </>
        }
      />

      <div className="surface-card flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors",
                filter === item.key
                  ? "border-accent/30 bg-accent/10 text-accent-soft"
                  : "border-transparent text-ink-muted hover:bg-white/[0.04] hover:text-ink-soft",
              )}
            >
              {item.key === "connected" ? <Wifi className="h-3 w-3" /> : null}
              {item.key === "attention" ? <ShieldAlert className="h-3 w-3" /> : null}
              {item.label}
              <span className={cn("tabular text-[9px]", filter === item.key ? "text-accent-soft/70" : "text-ink-faint")}>
                {counts[item.key]}
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-[200px] flex-1 sm:w-[250px] sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar provedor…"
              className="h-8 pl-8 text-[12px]"
              aria-label="Buscar provedor"
            />
          </div>
          <Select
            value={adapter}
            onChange={(event) => setAdapter(event.target.value)}
            className="h-8 min-w-[160px] text-[12px]"
            aria-label="Filtrar por adaptador"
          >
            <option value="all">Todos os adaptadores</option>
            {adapters.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <ReliabilityLegend />

      {isError && !data ? (
        <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading && !data ? (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="surface-card p-4">
              <div className="flex gap-3">
                <Skeleton className="h-11 w-11 rounded-[13px]" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-32" />
                  <Skeleton className="h-2 w-24" />
                </div>
              </div>
              <Skeleton className="mt-4 h-14 w-full" />
              <Skeleton className="mt-3 h-3 w-2/3" />
            </div>
          ))}
        </div>
      ) : filtered.length ? (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {filtered.map((provider) => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              monitoringBusy={pendingKey === `monitor:${provider.id}`}
              onToggleMonitoring={(enabled) =>
                void run(`monitor:${provider.id}`, () => api.setProviderMonitoring(provider.id, enabled))
              }
            />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyStrip
            icon={providers.length ? Sparkles : Boxes}
            title={providers.length ? "Nenhum provedor corresponde aos filtros" : "Nenhum provedor detectado"}
            description={
              providers.length
                ? "Ajuste a busca ou selecione outro estado. Os dados exibidos vêm exclusivamente do OpenCode e das APIs oficiais."
                : "Abra o OpenCode Desktop e use Redescobrir. A descoberta local não assume portas fixas."
            }
            action={
              providers.length ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setFilter("all");
                    setAdapter("all");
                    setSearch("");
                  }}
                >
                  Limpar filtros
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => void run("rediscover", () => api.rediscover())}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Redescobrir
                </Button>
              )
            }
          />
        </Card>
      )}
    </div>
  );
}
