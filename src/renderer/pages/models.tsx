import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Cpu, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/page-header";
import { EmptyStrip, ErrorNotice } from "@/components/common/feedback";
import { ModelList } from "@/components/model/model-list";
import { useModels, useProviders } from "@/hooks/use-api";
import { formatCompact, formatNumber } from "@/lib/format";
import { cn, errorMessage } from "@/lib/utils";
import type { ModelSummary } from "@shared/types";

type Filter = "all" | "free" | "quota" | "observed";
type Sort = "tokens" | "requests" | "name" | "recent";

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "free", label: "Gratuitos" },
  { key: "quota", label: "Com cota" },
  { key: "observed", label: "Observados" },
];

export function ModelsPage() {
  const [search, setSearch] = useState("");
  const [providerID, setProviderID] = useState("");
  const [sort, setSort] = useState<Sort>("tokens");
  const [filter, setFilter] = useState<Filter>("all");
  const { data: providers } = useProviders();

  const query = useMemo(
    () => ({
      providerID: providerID || undefined,
      search: search.trim() || undefined,
      includeObserved: true,
      limit: 1000,
      sort,
    }),
    [providerID, search, sort],
  );
  const { data, isLoading, isError, error, refetch, isFetching } = useModels(query);
  const models = data ?? [];

  const filtered = useMemo(
    () =>
      models.filter((model) => {
        if (filter === "free" && !model.freeTier) return false;
        if (filter === "quota" && !model.quota.length) return false;
        if (filter === "observed" && !model.observed) return false;
        return true;
      }),
    [filter, models],
  );

  const stats = useMemo(() => {
    const tokens = models.reduce((sum, model) => sum + model.usage.totalTokens, 0);
    const requests = models.reduce((sum, model) => sum + model.usage.requests, 0);
    return {
      total: models.length,
      observed: models.filter((model) => model.observed).length,
      free: models.filter((model) => model.freeTier).length,
      tokens,
      requests,
    };
  }, [models]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Catálogo e uso observado"
        title="Modelos"
        subtitle="Todos os modelos reais do OpenCode, incluindo os observados apenas no histórico. Modelos sem cota declarada permanecem sem percentual."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/quotas">
                Ver cotas
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SmallStat label="Modelos no catálogo" value={formatNumber(stats.total)} tone="info" />
        <SmallStat label="Com uso observado" value={formatNumber(stats.observed)} tone="accent" />
        <SmallStat label="Modelos gratuitos" value={formatNumber(stats.free)} tone="warning" />
        <SmallStat
          label="Tokens observados"
          value={formatCompact(stats.tokens)}
          hint={`${formatNumber(stats.requests)} requisições`}
          tone="spark"
        />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line/70 p-3 lg:flex-row lg:items-center lg:justify-between">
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
                    : "border-transparent text-ink-muted hover:bg-ink/[0.04] hover:text-ink-soft",
                )}
              >
                {item.key === "free" ? <Sparkles className="h-3 w-3" /> : null}
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar modelo…"
                className="h-8 pl-8 text-[12px]"
                aria-label="Buscar modelo"
              />
            </div>
            <Select
              value={providerID}
              onChange={(event) => setProviderID(event.target.value)}
              className="h-8 min-w-[170px] text-[12px]"
              aria-label="Filtrar por provedor"
            >
              <option value="">Todos os provedores</option>
              {(providers ?? []).map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </Select>
            <Select
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              className="h-8 min-w-[140px] text-[12px]"
              aria-label="Ordenar modelos"
            >
              <option value="tokens">Mais tokens</option>
              <option value="requests">Mais requisições</option>
              <option value="name">Nome</option>
              <option value="recent">Mais recentes</option>
            </Select>
          </div>
        </div>

        <div className="hidden items-center gap-3 border-b border-line/60 px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.09em] text-ink-faint md:flex">
          <span className="flex-1">Modelo</span>
          <span className="w-24 text-right">Tokens</span>
          <span className="w-16 text-right">Cota</span>
          <span className="w-20 text-center">Estado</span>
          <span className="w-[18px]" />
        </div>

        <CardContent className="p-2 sm:p-3">
          {isError && !data ? (
            <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
          ) : isLoading && !data ? (
            <div className="space-y-2 p-1">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="flex items-center gap-3 py-2">
                  <Skeleton className="h-9 w-9 rounded-[11px]" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-2.5 w-1/3" />
                    <Skeleton className="h-2 w-1/4" />
                  </div>
                  <Skeleton className="h-2.5 w-16" />
                </div>
              ))}
            </div>
          ) : filtered.length ? (
            <ModelList
              models={filtered}
              emptyTitle="Nenhum modelo corresponde aos filtros"
              emptyDescription="Ajuste a busca, o provedor ou o tipo de filtro."
            />
          ) : (
            <EmptyStrip
              icon={Cpu}
              title={models.length ? "Nenhum modelo corresponde aos filtros" : "Nenhum modelo detectado"}
              description={
                models.length
                  ? "Ajuste a busca ou selecione outro filtro."
                  : "Abra o OpenCode Desktop para que o catálogo real seja importado."
              }
              action={
                models.length ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSearch("");
                      setProviderID("");
                      setFilter("all");
                    }}
                  >
                    Limpar filtros
                  </Button>
                ) : null
              }
            />
          )}
        </CardContent>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 px-3 py-2 text-[10px] text-ink-faint">
          <span>
            {filtered.length} de {models.length} modelos
          </span>
          <span className="inline-flex items-center gap-2">
            {isFetching ? "Atualizando catálogo…" : "Catálogo local do OpenCode"}
            <Badge variant="outline" className="px-1.5 py-0 text-[8px]">
              somente leitura
            </Badge>
          </span>
        </div>
      </Card>
    </div>
  );
}

function SmallStat({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "neutral" | "info" | "accent" | "success" | "warning" | "danger" | "spark";
}) {
  const top =
    tone === "info"
      ? "border-t-info"
      : tone === "accent"
        ? "border-t-accent"
        : tone === "success"
          ? "border-t-success"
          : tone === "warning"
            ? "border-t-warning-fill"
            : tone === "danger"
              ? "border-t-clay-fill"
              : tone === "spark"
                ? "border-t-spark"
                : "border-t-line-strong";
  return (
    <div className={cn("surface-card border-t-4 px-4 py-3", top)}>
      <div className="text-[9px] font-bold uppercase tracking-[0.1em] text-ink-muted">{label}</div>
      <div className={cn("mt-1 font-display text-[19px] font-extrabold tabular", tone === "success" ? "text-success" : "text-ink")}>
        {value}
      </div>
      {hint ? <div className="mt-0.5 text-[10px] text-ink-faint">{hint}</div> : null}
    </div>
  );
}
