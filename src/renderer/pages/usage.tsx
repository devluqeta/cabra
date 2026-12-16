import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays, ChartNoAxesColumn, Coins, Download, FileJson, FileSpreadsheet, RefreshCw, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/common/page-header";
import { PeriodPicker } from "@/components/common/period-picker";
import { EmptyStrip, ErrorNotice, InfoTip } from "@/components/common/feedback";
import { StatCard } from "@/components/common/stat-card";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { UsageAreaChart, UsageBarChart, type UsageMetric } from "@/components/charts/usage-chart";
import { useModels, useProviders, useUsage } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { useUiStore } from "@/store/ui";
import { api } from "@/lib/api";
import {
  TIMEZONE,
  formatCompact,
  formatDateTime,
  formatNumber,
  formatUsd,
  modelPath,
  providerPath,
} from "@/lib/format";
import { zonedTimeToUtc, addZonedDays } from "@shared/quota";
import { cn, errorMessage } from "@/lib/utils";
import type { Period } from "@shared/types";

type ViewMode = "provider" | "model";

function dateInputValue(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function dateToIso(value: string, endOfDay: boolean): string | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  const start = zonedTimeToUtc(year, month, day, 0, 0, 0, TIMEZONE);
  if (!endOfDay) return start.toISOString();
  const next = addZonedDays(start, 1, TIMEZONE);
  return new Date(next.getTime() - 1).toISOString();
}

export function UsagePage() {
  const period = useUiStore((state) => state.period);
  const setPeriod = useUiStore((state) => state.setPeriod);
  const pushToast = useUiStore((state) => state.pushToast);
  const [metric, setMetric] = useState<UsageMetric>("tokens");
  const [view, setView] = useState<ViewMode>("provider");
  const [providerID, setProviderID] = useState("");
  const [modelID, setModelID] = useState("");
  const [fromDate, setFromDate] = useState(() => dateInputValue(addZonedDays(new Date(), -6, TIMEZONE)));
  const [toDate, setToDate] = useState(() => dateInputValue(new Date()));
  const [exporting, setExporting] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const { run, pendingKey } = useAsyncAction();
  const { data: providers } = useProviders();

  const from = period === "custom" ? dateToIso(fromDate, false) : undefined;
  const to = period === "custom" ? dateToIso(toDate, true) : undefined;

  const query = useMemo(
    () => ({
      period: period as Period,
      from,
      to,
      providerID: providerID || undefined,
      modelID: modelID || undefined,
      groupBy: view,
    }),
    [from, modelID, period, providerID, to, view],
  );
  const { data, isLoading, isError, error, refetch } = useUsage(query);
  const { data: models } = useModels({ providerID: providerID || undefined, limit: 1000, sort: "name", includeObserved: true });

  const byProvider = useMemo(
    () => [...(data?.byProvider ?? [])].filter((row) => row.usage.requests > 0).sort((a, b) => b.usage.totalTokens - a.usage.totalTokens),
    [data?.byProvider],
  );
  const byModel = useMemo(
    () => [...(data?.byModel ?? [])].filter((row) => row.usage.requests > 0).sort((a, b) => b.usage.totalTokens - a.usage.totalTokens),
    [data?.byModel],
  );
  const maxProviderTokens = Math.max(1, ...byProvider.map((row) => row.usage.totalTokens));
  const maxModelTokens = Math.max(1, ...byModel.map((row) => row.usage.totalTokens));
  const avgTokens = data && data.totals.requests > 0 ? data.totals.totalTokens / data.totals.requests : 0;

  async function exportData(format: "csv" | "json") {
    setExporting(format);
    try {
      const result = await api.exportHistory({
        format,
        period,
        from,
        to,
        providerID: providerID || undefined,
        modelID: modelID || undefined,
      });
      if (result.canceled) {
        pushToast({ kind: "info", title: "Exportação cancelada" });
      } else if (result.ok) {
        pushToast({ kind: "success", title: "Histórico exportado", message: result.message });
      } else {
        pushToast({ kind: "error", title: "Falha ao exportar", message: result.message });
      }
    } catch (exportError) {
      pushToast({ kind: "error", title: "Falha ao exportar", message: errorMessage(exportError) });
    } finally {
      setExporting(null);
    }
  }

  async function clearHistory() {
    const result = await run("clear-history", () => api.clearHistory());
    if (result) setConfirmClear(false);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Histórico local"
        title="Uso"
        subtitle="Agregações reais por provedor, modelo e período, construídas apenas com metadados de tokens e custo do OpenCode. Nenhum conteúdo de conversa é armazenado."
        actions={
          <>
            <Button variant="secondary" onClick={() => void exportData("csv")} loading={exporting === "csv"}>
              <FileSpreadsheet className="h-3.5 w-3.5" />
              CSV
            </Button>
            <Button variant="secondary" onClick={() => void exportData("json")} loading={exporting === "json"}>
              <FileJson className="h-3.5 w-3.5" />
              JSON
            </Button>
          </>
        }
      />

      <div className="surface-card flex flex-col gap-3 p-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <Label>Período</Label>
            <PeriodPicker value={period} onChange={setPeriod} includeCustom />
          </div>
          {period === "custom" ? (
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <Label htmlFor="usage-from">De</Label>
                <Input id="usage-from" type="date" value={fromDate} max={toDate} onChange={(event) => setFromDate(event.target.value)} className="h-8 w-[145px] text-[12px]" />
              </div>
              <div>
                <Label htmlFor="usage-to">Até</Label>
                <Input id="usage-to" type="date" value={toDate} min={fromDate} onChange={(event) => setToDate(event.target.value)} className="h-8 w-[145px] text-[12px]" />
              </div>
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div>
            <Label>Provedor</Label>
            <Select
              value={providerID}
              onChange={(event) => {
                setProviderID(event.target.value);
                setModelID("");
              }}
              className="h-8 min-w-[170px] text-[12px]"
            >
              <option value="">Todos</option>
              {(providers ?? []).map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Modelo</Label>
            <Select value={modelID} onChange={(event) => setModelID(event.target.value)} className="h-8 min-w-[200px] text-[12px]">
              <option value="">Todos</option>
              {(models ?? []).slice(0, 400).map((model) => (
                <option key={model.key} value={model.modelID}>
                  {model.name}
                </option>
              ))}
            </Select>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setProviderID("");
              setModelID("");
              setPeriod("7d");
            }}
          >
            Limpar
          </Button>
        </div>
      </div>

      {data ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-ink-faint">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3 w-3" />
            {data.range.label} · {formatDateTime(data.range.from)} → {formatDateTime(data.range.to)} · fuso {TIMEZONE}
          </span>
          <span className="inline-flex items-center gap-2">
            <Badge variant="outline" className="px-1.5 py-0 text-[8px]">
              {data.range.granularity === "hour" ? "hora" : "dia"}
            </Badge>
            {formatNumber(data.totals.requests)} requisições
          </span>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Requisições" value={data ? formatNumber(data.totals.requests) : "—"} hint="Mensagens assistentes com uso" icon={RefreshCw} />
        <StatCard label="Tokens" value={data ? formatCompact(data.totals.totalTokens) : "—"} hint={`Média ${formatCompact(avgTokens)}/req.`} icon={Zap} tone="accent" />
        <StatCard label="Custo" value={data ? formatUsd(data.totals.costUsd) : "—"} hint="Conforme informado pelo OpenCode" icon={Coins} tone="neutral" />
        <StatCard label="Provedores" value={data ? formatNumber(byProvider.length) : "—"} hint={data ? `${byModel.length} modelos usados` : undefined} icon={ChartNoAxesColumn} tone="info" />
      </div>

      {isError && !data ? (
        <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading && !data ? (
        <div className="space-y-4">
          <div className="surface-card p-5">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="mt-6 h-[280px] w-full" />
          </div>
          <div className="surface-card p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-5 h-[200px] w-full" />
          </div>
        </div>
      ) : !data || data.totals.requests === 0 ? (
        <Card>
          <EmptyStrip
            icon={ChartNoAxesColumn}
            title="Nenhum uso no período selecionado"
            description="O histórico é montado a partir de mensagens reais do OpenCode. Ajuste o período ou utilize um modelo para gerar telemetria."
            className="py-12"
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader className="flex-wrap gap-3">
                <div>
                  <CardTitle>Consumo ao longo do tempo</CardTitle>
                  <div className="mt-1 text-[11px] text-ink-muted">{data.range.label}</div>
                </div>
                <div className="flex items-center gap-0.5 rounded-xl border border-line bg-panel p-0.5">
                  {(
                    [
                      { key: "tokens", label: "Tokens" },
                      { key: "cost", label: "Custo" },
                      { key: "requests", label: "Req." },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => setMetric(option.key)}
                      aria-pressed={metric === option.key}
                      className={cn(
                        "h-7 rounded-lg px-2.5 text-[10px] font-bold transition-colors",
                        metric === option.key ? "bg-accent/12 text-accent" : "text-ink-faint hover:text-ink-soft",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <UsageAreaChart data={data.series} metric={metric} height={288} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Distribuição por {data.range.granularity === "hour" ? "hora" : "dia"}</CardTitle>
                  <div className="mt-1 text-[11px] text-ink-muted">Tokens por intervalo</div>
                </div>
                <InfoTip content="Cada barra usa a mesma agregação do histórico local. Horários seguem America/Sao_Paulo." />
              </CardHeader>
              <CardContent className="pt-4">
                <UsageBarChart data={data.series} metric="tokens" height={288} />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader className="flex-wrap gap-2">
                <div>
                  <CardTitle>Por provedor</CardTitle>
                  <div className="mt-1 text-[11px] text-ink-muted">Ranking de tokens no período filtrado.</div>
                </div>
                <div className="flex items-center gap-0.5 rounded-xl border border-line bg-panel p-0.5">
                  <button
                    type="button"
                    onClick={() => setView("provider")}
                    aria-pressed={view === "provider"}
                    className={cn("h-7 rounded-lg px-2.5 text-[10px] font-bold", view === "provider" ? "bg-accent/12 text-accent" : "text-ink-faint hover:text-ink-soft")}
                  >
                    Provedor
                  </button>
                  <button
                    type="button"
                    onClick={() => setView("model")}
                    aria-pressed={view === "model"}
                    className={cn("h-7 rounded-lg px-2.5 text-[10px] font-bold", view === "model" ? "bg-accent/12 text-accent" : "text-ink-faint hover:text-ink-soft")}
                  >
                    Modelo
                  </button>
                </div>
              </CardHeader>
              <CardContent className="pt-3">
                {byProvider.length ? (
                  <div className="space-y-2">
                    {byProvider.slice(0, 12).map((row) => (
                      <Link key={row.id} to={providerPath(row.id)} className="group block rounded-lg px-1.5 py-1.5 hover:bg-panel">
                        <div className="flex items-center gap-2.5">
                          <ProviderAvatar providerID={row.id} name={row.name} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[11px] text-ink-soft group-hover:text-ink">{row.name}</div>
                            <div className="text-[9px] text-ink-faint">{formatNumber(row.usage.requests)} req. · {formatUsd(row.usage.costUsd)}</div>
                          </div>
                          <div className="text-right text-[10px] text-ink-muted tabular">{formatCompact(row.usage.totalTokens)}</div>
                          <ArrowUpRight className="h-3 w-3 text-ink-faint opacity-0 group-hover:opacity-100" />
                        </div>
                        <div className="ml-[38px] mt-1 h-1 overflow-hidden rounded-full bg-line">
                          <div className="h-full rounded-full bg-chart-1" style={{ width: `${Math.max(2, (row.usage.totalTokens / maxProviderTokens) * 100)}%` }} />
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <EmptyStrip title="Sem uso por provedor" />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Por modelo</CardTitle>
                  <div className="mt-1 text-[11px] text-ink-muted">Modelos ordenados por tokens consumidos.</div>
                </div>
                <Badge variant="neutral">{byModel.length}</Badge>
              </CardHeader>
              <CardContent className="pt-3">
                {byModel.length ? (
                  <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                    {byModel.slice(0, 24).map((row) => (
                      <Link key={row.key} to={modelPath(row.providerID, row.modelID)} className="group block rounded-lg px-1.5 py-1.5 hover:bg-panel">
                        <div className="flex items-center gap-2.5">
                          <ProviderAvatar providerID={row.providerID} name={row.providerName} size="xs" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[11px] text-ink-soft group-hover:text-ink">{row.name}</div>
                            <div className="truncate text-[9px] text-ink-faint">{row.providerName} · {row.modelID}</div>
                          </div>
                          <div className="text-right text-[10px] text-ink-muted tabular">{formatCompact(row.usage.totalTokens)}</div>
                        </div>
                        <div className="ml-[26px] mt-1 h-1 overflow-hidden rounded-full bg-line">
                          <div className="h-full rounded-full bg-chart-3" style={{ width: `${Math.max(2, (row.usage.totalTokens / maxModelTokens) * 100)}%` }} />
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <EmptyStrip title="Sem uso por modelo" />
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-[10px] text-ink-faint">
          <Download className="h-3.5 w-3.5" />
          Exportações contêm apenas metadados de uso, sem prompts ou respostas.
        </div>
        <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
          <Trash2 className="h-3.5 w-3.5 text-danger" />
          Limpar histórico local
        </Button>
      </div>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Limpar todo o histórico local?"
        description="Isso apaga as linhas de uso importadas do OpenCode neste aplicativo. O banco do OpenCode não será alterado. Esta ação não pode ser desfeita."
        confirmLabel="Limpar histórico"
        loading={pendingKey === "clear-history"}
        onConfirm={() => void clearHistory()}
      />
    </div>
  );
}
