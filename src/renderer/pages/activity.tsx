import { useMemo, useState } from "react";
import { Activity, Pause, Play, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/common/page-header";
import { EmptyStrip, ErrorNotice } from "@/components/common/feedback";
import { ActivityTimeline } from "@/components/activity/activity-timeline";
import { useActivity, useProviders } from "@/hooks/use-api";
import { useNow } from "@/hooks/use-now";
import { api } from "@/lib/api";
import { ACTIVITY_LABEL, formatRelative, severityDot } from "@/lib/format";
import { cn, errorMessage } from "@/lib/utils";
import type { ActivityEvent, ActivityKind } from "@shared/types";

const KIND_OPTIONS = Object.entries(ACTIVITY_LABEL) as Array<[ActivityKind, string]>;
const SEVERITY_OPTIONS = [
  { value: "info", label: "Informação" },
  { value: "success", label: "Sucesso" },
  { value: "warning", label: "Atenção" },
  { value: "error", label: "Erro" },
] as const;

export function ActivityPage() {
  const [providerID, setProviderID] = useState("");
  const [kind, setKind] = useState<ActivityKind | "">("");
  const [severity, setSeverity] = useState<"info" | "success" | "warning" | "error" | "">("");
  const [search, setSearch] = useState("");
  const [displayPaused, setDisplayPaused] = useState(false);
  const [frozen, setFrozen] = useState<ActivityEvent[] | null>(null);
  const now = useNow(10_000);
  const { data: providers } = useProviders();

  const query = useMemo(
    () => ({ limit: 400, providerID: providerID || undefined, kind: kind || undefined, severity: severity || undefined }),
    [kind, providerID, severity],
  );
  const { data, isLoading, isError, error, refetch, isFetching, dataUpdatedAt } = useActivity(query);
  const liveEvents = data ?? [];
  const events = displayPaused && frozen ? frozen : liveEvents;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return events;
    return events.filter(
      (event) =>
        event.title.toLowerCase().includes(term) ||
        (event.detail ?? "").toLowerCase().includes(term) ||
        (event.modelID ?? "").toLowerCase().includes(term) ||
        (event.providerID ?? "").toLowerCase().includes(term),
    );
  }, [events, search]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const event of liveEvents) map.set(event.kind, (map.get(event.kind) ?? 0) + 1);
    return map;
  }, [liveEvents]);

  function togglePause() {
    if (displayPaused) {
      setDisplayPaused(false);
      setFrozen(null);
    } else {
      setFrozen(liveEvents);
      setDisplayPaused(true);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Linha do tempo"
        title="Atividade"
        subtitle="Eventos reais do OpenCode, consultas de cota, alertas e falhas. A pausa congela apenas a exibição; a coleta continua em segundo plano."
        actions={
          <>
            <Button variant={displayPaused ? "success" : "secondary"} onClick={togglePause}>
              {displayPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {displayPaused ? "Retomar exibição" : "Pausar exibição"}
            </Button>
            <Button variant="ghost" onClick={() => void refetch()} loading={isFetching}>
              <RefreshCw className="h-3.5 w-3.5" />
              Atualizar
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={displayPaused ? "warning" : "success"} dot>
          {displayPaused ? "exibição congelada" : "ao vivo"}
        </Badge>
        {displayPaused ? (
          <span className="text-[10px] text-ink-faint">
            {frozen?.length ?? 0} eventos congelados · coleta ativa. A linha do tempo ao vivo foi atualizada {formatRelative(new Date(dataUpdatedAt).toISOString(), now)}.
          </span>
        ) : (
          <span className="text-[10px] text-ink-faint">
            Última atualização {dataUpdatedAt ? formatRelative(new Date(dataUpdatedAt).toISOString(), now) : "agora"} · {liveEvents.length} eventos carregados
          </span>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1.5 text-[9px] text-ink-faint">
          {(["usage", "quota.refresh", "model.selected", "error"] as ActivityKind[]).map((item) => (
            <span key={item} className="inline-flex items-center gap-1 rounded-full border border-line bg-white/[0.02] px-2 py-0.5">
              <span className={cn("h-1.5 w-1.5 rounded-full", severityDot(item === "error" ? "error" : "info"))} />
              {ACTIVITY_LABEL[item]} {counts.get(item) ?? 0}
            </span>
          ))}
        </div>
      </div>

      <div className="surface-card flex flex-col gap-2 p-3 lg:flex-row lg:items-center">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar no título, detalhe, provedor ou modelo…"
            className="h-8 pl-8 text-[12px]"
            aria-label="Buscar atividade"
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select
            value={providerID}
            onChange={(event) => setProviderID(event.target.value)}
            className="h-8 min-w-[160px] text-[12px]"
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
            value={kind}
            onChange={(event) => setKind(event.target.value as ActivityKind | "")}
            className="h-8 min-w-[150px] text-[12px]"
            aria-label="Filtrar por tipo"
          >
            <option value="">Todos os tipos</option>
            {KIND_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            value={severity}
            onChange={(event) => setSeverity(event.target.value as typeof severity)}
            className="h-8 min-w-[140px] text-[12px]"
            aria-label="Filtrar por severidade"
          >
            <option value="">Todas as severidades</option>
            {SEVERITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Linha do tempo</CardTitle>
            <div className="mt-1 text-[11px] text-ink-muted">
              {filtered.length} eventos exibidos · sem prompts, respostas, caminhos de projeto ou outros conteúdos sensíveis.
            </div>
          </div>
          {displayPaused ? <Badge variant="warning">congelado</Badge> : <Badge variant="success" dot>ao vivo</Badge>}
        </CardHeader>
        <CardContent className="pt-4">
          {isError && !data ? (
            <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
          ) : isLoading && !data ? (
            <div className="space-y-3">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="flex gap-3">
                  <Skeleton className="h-3 w-3 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-2.5 w-1/2" />
                    <Skeleton className="h-2 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ActivityTimeline
              events={filtered}
              emptyTitle={liveEvents.length ? "Nenhum evento corresponde aos filtros" : "Nenhuma atividade registrada"}
              emptyDescription={
                liveEvents.length
                  ? "Ajuste a busca ou os filtros de provedor, tipo e severidade."
                  : "Os eventos surgem quando o OpenCode emite atualizações reais ou quando uma cota é consultada."
              }
            />
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2 text-[9px] text-ink-faint">
        <Activity className="h-3.5 w-3.5" />
        Eventos são mantidos localmente para histórico e depuração. A coleta pode ser pausada no topo da janela ou nesta tela.
      </div>
    </div>
  );
}
