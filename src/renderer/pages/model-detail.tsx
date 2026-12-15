import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  CircleAlert,
  Copy,
  Cpu,
  Layers,
  ShieldAlert,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PeriodPicker } from "@/components/common/period-picker";
import { EmptyStrip, ErrorNotice } from "@/components/common/feedback";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import { ReliabilityBadge, StateBadge } from "@/components/common/status";
import { StatCard } from "@/components/common/stat-card";
import { QuotaInspector, QuotaMeter } from "@/components/quota/quota-meter";
import { UsageAreaChart } from "@/components/charts/usage-chart";
import { useModel } from "@/hooks/use-api";
import { useUiStore } from "@/store/ui";
import { useUiStore as useUiStoreDirect } from "@/store/ui";
import {
  formatCompact,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatReset,
  formatUsd,
  modelPath,
  providerPath,
  sumSeries,
} from "@/lib/format";
import { formatCountdown } from "@shared/quota";
import { cn, errorMessage } from "@/lib/utils";
import type { QuotaLimit } from "@shared/types";

export function ModelDetailPage() {
  const params = useParams();
  const providerID = params.providerID ?? "";
  const modelID = params["*"] ?? "";
  const period = useUiStore((state) => state.period);
  const setPeriod = useUiStore((state) => state.setPeriod);
  const pushToast = useUiStoreDirect((state) => state.pushToast);
  const { data: model, isLoading, isError, error, refetch } = useModel(providerID, modelID, period);
  const [inspected, setInspected] = useState<QuotaLimit | null>(null);

  if (isError && !model) {
    return (
      <div>
        <PageHeaderBack />
        <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
      </div>
    );
  }

  if (isLoading && !model) return <ModelDetailSkeleton />;

  if (!model) {
    return (
      <div className="space-y-4">
        <PageHeaderBack />
        <Card>
          <EmptyStrip
            icon={CircleAlert}
            title="Modelo não encontrado"
            description="O modelo pode não existir no catálogo do OpenCode ou o identificador está incompleto."
            action={
              <Button asChild size="sm" variant="secondary">
                <Link to="/models">Voltar aos modelos</Link>
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const totals = sumSeries(model.series);

  async function copyModelID() {
    try {
      await navigator.clipboard.writeText(modelID);
      pushToast({ kind: "success", title: "Identificador copiado", message: modelID });
    } catch {
      pushToast({ kind: "warning", title: "Não foi possível copiar", message: "Copie manualmente: " + modelID });
    }
  }

  return (
    <div className="space-y-5">
      <PageHeaderBack />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <ProviderAvatar providerID={model.providerID} name={model.providerName} size="lg" className="h-12 w-12 rounded-[14px] text-[13px]" />
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.15em] text-accent-soft/80">Modelo</div>
            <h1 className="mt-0.5 flex flex-wrap items-center gap-2 font-display text-[24px] font-semibold tracking-[-0.03em] text-ink sm:text-[27px]">
              <span className="break-all">{model.name}</span>
              {model.freeTier ? (
                <Badge variant="success" className="px-2 py-0.5 text-[9px]">
                  gratuito
                </Badge>
              ) : null}
              {model.observed && !model.registered ? <Badge variant="info">somente observado</Badge> : null}
              {model.status === "deprecated" ? <Badge variant="warning">descontinuado</Badge> : null}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Link
                to={providerPath(model.providerID)}
                className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted transition-colors hover:text-ink"
              >
                <ProviderAvatar providerID={model.providerID} name={model.providerName} size="xs" />
                {model.providerName}
                <ArrowUpRight className="h-3 w-3" />
              </Link>
              <span className="font-mono text-[10px] text-ink-faint">{model.modelID}</span>
              <button
                type="button"
                onClick={() => void copyModelID()}
                className="grid h-6 w-6 place-items-center rounded text-ink-faint transition-colors hover:bg-white/[0.05] hover:text-ink"
                aria-label="Copiar identificador do modelo"
              >
                <Copy className="h-3 w-3" />
              </button>
              <StateBadge state={model.quotaState} />
              {model.sharedQuota ? (
                <Badge variant="accent" className="gap-1">
                  <Layers className="h-2.5 w-2.5" />
                  cota compartilhada
                </Badge>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker value={period} onChange={setPeriod} />
          <Button asChild variant="secondary">
            <Link to={providerPath(model.providerID)}>Abrir provedor</Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Requisições no período" value={formatNumber(totals.requests)} hint={`Total histórico: ${formatNumber(model.usage.requests)}`} icon={Zap} />
        <StatCard label="Tokens no período" value={formatCompact(totals.totalTokens)} hint={`Hoje: ${formatCompact(model.usageToday.totalTokens)}`} />
        <StatCard label="Custo no período" value={formatUsd(totals.costUsd)} hint={`Histórico: ${formatUsd(model.usage.costUsd)}`} />
        <StatCard
          label="Sessões"
          value={formatNumber(model.sessions.length)}
          hint={model.activeSessions > 0 ? `${model.activeSessions} sessão(ões) ativa(s)` : "Nenhuma sessão ativa"}
          icon={Users}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Uso no período</CardTitle>
              <div className="mt-1 text-[11px] text-ink-muted">
                {formatNumber(totals.requests)} requisições · {formatCompact(totals.totalTokens)} tokens · {formatUsd(totals.costUsd)}
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {totals.requests > 0 ? (
              <UsageAreaChart data={model.series} metric="tokens" height={260} />
            ) : (
              <EmptyStrip
                icon={Sparkles}
                title="Nenhum uso neste período"
                description="Selecione outro período para consultar o histórico real deste modelo."
                className="min-h-[260px]"
              />
            )}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line/70 pt-3 sm:grid-cols-4">
              <Mini label="Entrada" value={formatCompact(totals.inputTokens)} />
              <Mini label="Saída" value={formatCompact(totals.outputTokens)} />
              <Mini label="Raciocínio" value={formatCompact(totals.reasoningTokens)} />
              <Mini label="Cache lido" value={formatCompact(totals.cacheReadTokens)} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Ficha do modelo</CardTitle>
              <div className="mt-1 text-[11px] text-ink-muted">Metadados do catálogo local do OpenCode.</div>
            </div>
            <Badge variant="outline">{model.status}</Badge>
          </CardHeader>
          <CardContent className="space-y-2 pt-4 text-[11px]">
            <Row label="Provedor" value={model.providerName} />
            <Row label="Identificador" value={model.modelID} mono />
            <Row label="Ativado no OpenCode" value={model.enabled ? "sim" : "não"} />
            <Row label="Registrado no catálogo" value={model.registered ? "sim" : "não"} />
            <Row label="Uso observado" value={model.observed ? "sim" : "não"} />
            <Row label="Contexto" value={model.contextLimit ? formatCompact(model.contextLimit) : "não informado"} />
            <Row label="Saída máxima" value={model.outputLimit ? formatCompact(model.outputLimit) : "não informado"} />
            <Row
              label="Custo entrada"
              value={model.costInputPerMillion !== undefined ? `${formatUsd(model.costInputPerMillion)} / 1M` : "não informado"}
            />
            <Row
              label="Custo saída"
              value={model.costOutputPerMillion !== undefined ? `${formatUsd(model.costOutputPerMillion)} / 1M` : "não informado"}
            />
            <Row label="Último uso" value={model.lastUsedAt ? formatDateTime(model.lastUsedAt) : "nunca observado"} />
            <div className="flex items-center justify-between border-t border-line/70 pt-2.5">
              <span className="text-ink-faint">Confiabilidade da cota</span>
              <ReliabilityBadge reliability={model.quota[0]?.reliability ?? "unavailable"} />
            </div>
          </CardContent>
        </Card>
      </div>

      <section>
        <div className="mb-3 flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-ink">Cotas aplicáveis</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Medidores independentes. Uma cota compartilhada é exibida uma vez por escopo, sem combinar limites distintos.
            </p>
          </div>
          <Button asChild size="sm" variant="ghost">
            <Link to="/quotas">
              Ver todas
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </Button>
        </div>
        {model.quota.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {model.quota.map((limit) => (
              <QuotaMeter key={limit.key} limit={limit} onSelect={setInspected} showProvider />
            ))}
          </div>
        ) : (
          <Card>
            <EmptyStrip
              icon={ShieldAlert}
              title="Quota não disponível para consulta automática"
              description="Este modelo não possui limite declarado por endpoint ou cabeçalho. O uso observado acima continua sendo real, mas a disponibilidade restante é desconhecida."
            />
          </Card>
        )}
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Sessões que usaram este modelo</CardTitle>
              <div className="mt-1 text-[11px] text-ink-muted">
                Somente metadados de telemetria. Nenhum prompt, resposta ou conteúdo de conversa é armazenado.
              </div>
            </div>
            <Badge variant="neutral">{model.sessions.length}</Badge>
          </CardHeader>
          <CardContent className="pt-3">
            {model.sessions.length ? (
              <div className="space-y-1">
                <div className="hidden grid-cols-[1fr_70px_100px_90px] gap-3 px-2 text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-faint sm:grid">
                  <span>Sessão</span>
                  <span className="text-right">Req.</span>
                  <span className="text-right">Tokens</span>
                  <span className="text-right">Custo</span>
                </div>
                {model.sessions.slice(0, 40).map((session) => (
                  <div key={session.id} className="grid grid-cols-2 items-center gap-3 rounded-lg px-2 py-1.5 text-[10px] hover:bg-white/[0.025] sm:grid-cols-[1fr_70px_100px_90px]">
                    <div className="col-span-2 min-w-0 sm:col-span-1">
                      <div className="truncate font-mono text-[10px] text-ink-muted">{session.id.slice(0, 14)}</div>
                      <div className="mt-0.5 text-[9px] text-ink-faint">
                        {formatDateTime(session.firstUsedAt)} → {formatDateTime(session.lastUsedAt)}
                      </div>
                    </div>
                    <div className="text-right text-ink-soft tabular">{formatNumber(session.requests)}</div>
                    <div className="text-right text-ink-soft tabular">{formatCompact(session.totalTokens)}</div>
                    <div className="text-right text-ink-soft tabular">{formatUsd(session.costUsd)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyStrip icon={Users} title="Nenhuma sessão com este modelo" description="A telemetria só lista sessões reais importadas do OpenCode." />
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Provedor</CardTitle>
              <Button asChild size="sm" variant="ghost">
                <Link to={providerPath(model.provider.id)}>
                  Detalhes
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-3">
              <div className="flex items-center gap-2.5">
                <ProviderAvatar providerID={model.provider.id} name={model.provider.name} />
                <div className="min-w-0">
                  <div className="truncate text-[12px] text-ink-soft">{model.provider.name}</div>
                  <div className="text-[10px] text-ink-faint">{model.provider.adapterName}</div>
                </div>
                <StateBadge state={model.provider.quotaState} className="ml-auto" />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Mini label="Cotas" value={formatNumber(model.provider.limits.length)} />
                <Mini label="Modelos" value={formatNumber(model.provider.modelCount)} />
                <Mini label="Tokens hoje" value={formatCompact(model.provider.usageToday.totalTokens)} />
                <Mini label="Confiabilidade" value={model.provider.reliability.toUpperCase()} />
              </div>
            </CardContent>
          </Card>

          {model.errors.length ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-danger" />
                  Erros
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 pt-3">
                {model.errors.slice(0, 6).map((item) => (
                  <div key={item.id} className="rounded-lg border border-danger/15 bg-danger/[0.04] px-3 py-2 text-[10px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-danger">{item.status ? `HTTP ${item.status}` : "falha"}</span>
                      <span className="text-ink-faint">{formatDateTime(item.at)}</span>
                    </div>
                    <div className="mt-0.5 text-ink-muted">{item.message}</div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      {model.quota.length ? (
        <div className="flex flex-wrap gap-3 text-[9px] text-ink-faint">
          {model.quota.map((limit) => (
            <span key={limit.key}>
              {limit.label}:{" "}
              <span className="text-ink-muted">
                {limit.exhausted
                  ? "esgotada"
                  : limit.resetAt
                    ? `renova em ${formatCountdown(limit.resetAt)}`
                    : formatReset(limit.resetAt, limit.resetSource)}
              </span>
              {limit.percentUsed !== undefined ? ` · ${formatPercent(limit.percentUsed, 1)}` : ""}
            </span>
          ))}
        </div>
      ) : null}

      <QuotaInspector limit={inspected} open={Boolean(inspected)} onOpenChange={(open) => !open && setInspected(null)} />
    </div>
  );
}

function PageHeaderBack() {
  return (
    <Link to="/models" className="inline-flex items-center gap-1.5 text-[11px] text-ink-faint transition-colors hover:text-ink-soft">
      <ArrowLeft className="h-3.5 w-3.5" />
      Modelos
    </Link>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3">
      <span className="shrink-0 text-ink-faint">{label}</span>
      <span className={cn("min-w-0 truncate text-right text-ink-soft", mono && "font-mono text-[10px]")}>{value}</span>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line/70 bg-white/[0.015] px-2.5 py-1.5">
      <div className="text-[9px] uppercase tracking-[0.08em] text-ink-faint">{label}</div>
      <div className="mt-0.5 truncate text-[11px] text-ink-soft tabular">{value}</div>
    </div>
  );
}

function ModelDetailSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-3 w-20" />
      <div className="flex items-center gap-3">
        <Skeleton className="h-12 w-12 rounded-[14px]" />
        <div className="space-y-2">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-6 w-56" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="surface-card p-4">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="mt-3 h-6 w-28" />
          </div>
        ))}
      </div>
      <div className="surface-card p-5">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="mt-5 h-[260px] w-full" />
      </div>
    </div>
  );
}
