import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowUpRight,
  Bell,
  Bot,
  Brain,
  CircleAlert,
  CircleCheck,
  Clock3,
  Coins,
  Cpu,
  Database,
  Gauge,
  Layers,
  Network,
  Pause,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
  Zap,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, SectionHeading } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { PeriodPicker } from "@/components/common/period-picker";
import { EmptyStrip, ErrorNotice } from "@/components/common/feedback";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import { CabraMark, CabraMascot } from "@/components/brand/cabra-mark";
import { ReliabilityBadge, StateBadge, StatusDot } from "@/components/common/status";
import { QuotaMeter } from "@/components/quota/quota-meter";
import { ProviderRingsGrid } from "@/components/quota/provider-quota-rings";
import { UsageAreaChart, type UsageMetric } from "@/components/charts/usage-chart";
import { useDashboard, useWorkspace } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { useNow } from "@/hooks/use-now";
import { useUiStore } from "@/store/ui";
import { api } from "@/lib/api";
import {
  ACTIVITY_LABEL,
  SOURCE_LABEL,
  TIMEZONE,
  alertTone,
  formatCompact,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatRelative,
  formatTime,
  formatUsd,
  modelPath,
  providerPath,
  severityDot,
  severityText,
  stateDot,
  sumSeries,
} from "@/lib/format";
import { formatCountdown } from "@shared/quota";
import { cn, errorMessage } from "@/lib/utils";
import { useState } from "react";

export function DashboardPage() {
  const period = useUiStore((state) => state.period);
  const setPeriod = useUiStore((state) => state.setPeriod);
  const [metric, setMetric] = useState<UsageMetric>("tokens");
  const now = useNow(10_000);
  const { data, isLoading, isError, error, refetch } = useDashboard(period);
  const workspace = useWorkspace();
  const { run, pendingKey } = useAsyncAction();
  const navigate = useNavigate();

  if (isError && !data) {
    return (
      <div>
        <PageHeader title="Painel" subtitle="Visão operacional do OpenCode e das cotas reais dos provedores." />
        <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
      </div>
    );
  }

  if (!data) return <DashboardSkeleton />;

  const totals = sumSeries(data.series);
  const connected = data.providers.filter(
    (provider) => provider.connection === "connected" || provider.connection === "observed",
  );
  const providersByUsage = [...data.providers]
    .sort((a, b) => b.usageToday.totalTokens - a.usageToday.totalTokens || b.usage.totalTokens - a.usage.totalTokens)
    .slice(0, 6);
  const topModels = data.topModels.slice(0, 5);
  const maxModelTokens = Math.max(1, ...topModels.map((model) => model.usage.totalTokens));
  const showDisconnected = data.connection.state !== "connected";
  const alerts = data.alerts.slice(0, 4);
  const nearLimit = data.nearLimit.slice(0, 8);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tempo real · dados reais"
        title="Painel operacional"
        subtitle="Uso observado do OpenCode, cotas declaradas por cada provedor e atividade da sua instância local. Nenhum percentual é inventado."
        actions={<PeriodPicker value={period} onChange={setPeriod} />}
      />

      <div className="hero-band overflow-hidden p-5">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="min-w-0 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/80">
              <span className="h-1.5 w-1.5 rounded-full bg-red-neon shadow-[0_0_10px_2px_var(--cabra-glow)]" />
              Dados reais · {formatTime(data.generatedAt)}
            </div>
            <div>
              <div className="font-display text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-white sm:text-[30px]">
                Sua IA. <span className="text-red-soft">Seu controle.</span>
              </div>
              <div className="mt-1 text-[11px] text-white/60">
                Resumo do ambiente local do OpenCode, sem estimativas inventadas.
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <HeroStat icon={Network} tone="accent" label="Provedores" value={`${connected.length}/${data.counts.providers}`} />
              <HeroStat icon={Cpu} tone="neutral" label="Modelos" value={formatNumber(data.counts.models)} />
              <HeroStat icon={Radio} tone="neutral" label="Requisições" value={formatNumber(totals.requests)} />
              <HeroStat icon={Zap} tone="neon" label="Tokens" value={formatCompact(totals.totalTokens)} />
              <HeroStat icon={Bot} tone="neutral" label="Agentes" value={formatNumber(workspace.data?.counts.active ?? 0)} />
              <HeroStat icon={Bell} tone="deep" label="Alertas" value={formatNumber(data.alertsUnread)} />
            </div>
          </div>
          <div className="hidden shrink-0 xl:block">
            <div className="rounded-3xl border border-white/10 bg-black/40 p-3">
              <CabraMascot state={data.monitoringPaused ? "sleeping" : "idle"} size={140} />
            </div>
          </div>
        </div>
      </div>

      {showDisconnected || data.monitoringPaused ? (
        <div
          className={cn(
            "flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
            data.monitoringPaused
              ? "border-warning/20 bg-warning/[0.05]"
              : "border-danger/20 bg-danger/[0.05]",
          )}
        >
          <div className="flex items-start gap-2.5">
            {data.monitoringPaused ? (
              <Pause className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            ) : (
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            )}
            <div>
              <div className="text-[12px] font-medium text-ink">
                {data.monitoringPaused ? "Monitoramento pausado" : "OpenCode Desktop não conectado"}
              </div>
              <div className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                {data.monitoringPaused
                  ? "A coleta está suspensa. O histórico existente continua disponível e nada é enviado para fora deste computador."
                  : data.connection.lastError ?? "Abra o OpenCode Desktop para permitir a descoberta automática da API local."}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            {data.monitoringPaused ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void run("resume", () => api.setMonitoringPaused(false))}
                loading={pendingKey === "resume"}
              >
                <Zap className="h-3.5 w-3.5" />
                Retomar
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void run("rediscover", () => api.rediscover())}
              loading={pendingKey === "rediscover"}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Redescobrir
            </Button>
            <Button size="sm" variant="ghost" asChild>
              <Link to="/diagnostics">Diagnóstico</Link>
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Requisições"
          value={formatNumber(totals.requests)}
          hint={`Hoje: ${formatNumber(data.usageToday.requests)}`}
          icon={Radio}
          tone="info"
          side={`${formatNumber(data.counts.observedModels)} modelos observados`}
        />
        <StatCard
          label="Tokens"
          value={formatCompact(totals.totalTokens)}
          hint={`Entrada ${formatCompact(totals.inputTokens)} · Saída ${formatCompact(totals.outputTokens)}`}
          icon={Zap}
          tone="accent"
          side={`Hoje: ${formatCompact(data.usageToday.totalTokens)}`}
        />
        <StatCard
          label="Custo observado"
          value={formatUsd(totals.costUsd)}
          hint="Informado pelo OpenCode"
          icon={Coins}
          tone="warning"
          side={`7 dias: ${formatUsd(data.usage7d.costUsd)}`}
        />
        <StatCard
          label="Cotas monitoradas"
          value={formatNumber(data.quota.total)}
          hint={`${data.quota.official} oficiais · ${data.quota.header} por cabeçalho`}
          icon={Gauge}
          tone={data.quota.nearLimit > 0 ? "danger" : "neutral"}
          side={
            data.quota.nearLimit > 0
              ? `${data.quota.nearLimit} em atenção${data.quota.exhausted ? ` · ${data.quota.exhausted} esgotada(s)` : ""}`
              : "Nenhuma cota em atenção"
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Provedores conectados"
          value={`${formatNumber(data.counts.connectedProviders)}/${formatNumber(data.counts.providers)}`}
          hint="Instância local e credenciais"
          icon={Network}
          tone="info"
          side={connected.length ? `${connected.length} com uso observado` : "Aguardando conexão"}
        />
        <StatCard
          label="Modelos disponíveis"
          value={formatNumber(data.counts.models)}
          hint={`${formatNumber(data.counts.observedModels)} monitorados`}
          icon={Cpu}
          tone="warning"
          side="Do catálogo real do OpenCode"
        />
        <StatCard
          label="Agentes em atividade"
          value={formatNumber(workspace.data?.counts.active ?? 0)}
          hint={`${formatNumber(workspace.data?.counts.total ?? 0)} no total observado`}
          icon={Bot}
          tone="spark"
          side="Sessões reais, nunca simuladas"
        />
        <StatCard
          label="Alertas não lidos"
          value={formatNumber(data.alertsUnread)}
          hint={data.alertsUnread ? "Requer atenção" : "Tudo em dia"}
          icon={Bell}
          tone={data.alertsUnread ? "danger" : "neutral"}
          side={`${data.quota.nearLimit} cota(s) em atenção`}
        />
        <StatCard
          label="Tokens de entrada"
          value={formatCompact(data.usageToday.inputTokens)}
          hint="Prompt enviado ao modelo"
          icon={ArrowDownToLine}
          tone="info"
        />
        <StatCard
          label="Tokens de saída"
          value={formatCompact(data.usageToday.outputTokens)}
          hint="Resposta gerada"
          icon={ArrowUpFromLine}
          tone="accent"
        />
        <StatCard
          label="Tokens de raciocínio"
          value={formatCompact(data.usageToday.reasoningTokens)}
          hint="Modelos com cadeia de pensamento"
          icon={Brain}
          tone="success"
        />
        <StatCard
          label="Consumo em cache"
          value={formatCompact(data.usageToday.cacheReadTokens)}
          hint="Leitura de cache do provedor"
          icon={Database}
          tone="neutral"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader className="flex-wrap gap-3">
            <div>
              <CardTitle>Consumo no período</CardTitle>
              <div className="mt-1 text-[11px] text-ink-muted">
                {formatNumber(totals.requests)} requisições · {formatCompact(totals.totalTokens)} tokens ·{" "}
                {formatUsd(totals.costUsd)}
              </div>
            </div>
            <div className="flex items-center gap-0.5 rounded-xl border border-line bg-panel p-0.5">
              {(
                [
                  { key: "tokens", label: "Tokens" },
                  { key: "cost", label: "Custo" },
                  { key: "requests", label: "Requisições" },
                ] as const
              ).map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setMetric(option.key)}
                  aria-pressed={metric === option.key}
                  className={cn(
                    "h-7 rounded-lg px-2.5 text-[10px] font-bold transition-colors",
                    metric === option.key ? "bg-accent text-accent-ink" : "text-ink-muted hover:text-ink",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {totals.requests > 0 ? (
              <UsageAreaChart data={data.series} metric={metric} height={268} />
            ) : (
              <EmptyStrip
                icon={Sparkles}
                title="Nenhum uso registrado neste período"
                description="Os gráficos são construídos a partir das mensagens reais do OpenCode. Assim que uma requisição for concluída, ela aparece aqui."
                className="min-h-[268px]"
              />
            )}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line/70 pt-3 sm:grid-cols-4">
              <MiniMetric label="Entrada" value={formatCompact(totals.inputTokens)} />
              <MiniMetric label="Saída" value={formatCompact(totals.outputTokens)} />
              <MiniMetric label="Cache lido" value={formatCompact(totals.cacheReadTokens)} />
              <MiniMetric label="Raciocínio" value={formatCompact(totals.reasoningTokens)} />
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CardTitle>Agora</CardTitle>
                {data.current ? (
                  <Badge variant="success" dot>
                    em execução
                  </Badge>
                ) : (
                  <Badge variant="neutral" dot>
                    ocioso
                  </Badge>
                )}
              </div>
              <span className="text-[10px] text-ink-faint">{formatTime(data.generatedAt)}</span>
            </CardHeader>
            <CardContent className="pt-4">
              {data.current ? (
                <div>
                  <div className="flex items-center gap-2.5">
                    <ProviderAvatar providerID={data.current.providerID} name={data.current.providerName} />
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-medium text-ink">{data.current.modelName}</div>
                      <div className="truncate text-[10px] text-ink-faint">{data.current.providerName}</div>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <MiniMetric label="Entrada" value={formatCompact(data.current.tokens.inputTokens)} />
                    <MiniMetric label="Saída" value={formatCompact(data.current.tokens.outputTokens)} />
                    <MiniMetric label="Total" value={formatCompact(data.current.tokens.totalTokens)} />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[10px] text-ink-faint">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 className="h-3 w-3" />
                      Início {formatRelative(data.current.startedAt, now)}
                    </span>
                    <span className="tabular">{formatUsd(data.current.tokens.costUsd)}</span>
                  </div>
                </div>
              ) : (
                <EmptyStrip
                  icon={Radio}
                  title="Nenhuma sessão em execução"
                  description="Os eventos reais do OpenCode aparecem aqui e atualizam o painel em tempo real."
                  className="py-6"
                />
              )}
              <div className="mt-4 space-y-2 border-t border-line/70 pt-3 text-[10px]">
                <div className="flex items-center justify-between">
                  <span className="text-ink-faint">Última sincronização</span>
                  <span className="text-ink-muted">{data.lastSyncAt ? formatRelative(data.lastSyncAt, now) : "Ainda não houve"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-faint">Próxima consulta</span>
                  <span className="text-ink-muted">
                    {data.nextSyncAt ? formatCountdown(data.nextSyncAt, new Date(now)) : "Sob demanda"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-faint">Provedores conectados</span>
                  <span className="text-ink-muted">
                    {connected.length} de {data.counts.providers}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-faint">Alertas não lidos</span>
                  <Link to="/alerts" className="inline-flex items-center gap-1 text-ink-muted hover:text-ink">
                    {data.alertsUnread}
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Cotas por confiabilidade</CardTitle>
                <div className="mt-1 text-[10px] text-ink-muted">Cada limite é um medidor independente.</div>
              </div>
              <Button asChild size="sm" variant="ghost">
                <Link to="/quotas">
                  Ver todas
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2 pt-4">
              <ReliabilityCount label="Oficial" value={data.quota.official} dot="bg-success" />
              <ReliabilityCount label="Cabeçalho" value={data.quota.header} dot="bg-info" />
              <ReliabilityCount label="Estimado" value={data.quota.estimated} dot="bg-warning-fill" />
              <ReliabilityCount label="Manual" value={data.quota.manual} dot="bg-spark" />
              <ReliabilityCount label="Indisponível" value={data.quota.unavailable} dot="bg-ink-faint" wide />
            </CardContent>
          </Card>
        </div>
      </div>

      <section>
        <SectionHeading
          title="Cotas que exigem atenção"
          description="Medidores independentes, exatamente como reportados pela fonte. Nenhum valor é combinado."
          actions={
            <Button asChild size="sm" variant="ghost">
              <Link to="/quotas">
                Todas as cotas
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </Button>
          }
        />
        {nearLimit.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {nearLimit.map((limit) => (
              <QuotaMeter key={limit.key} limit={limit} compact showProvider />
            ))}
          </div>
        ) : (
          <Card>
            <EmptyStrip
              icon={CircleCheck}
              title="Nenhuma cota próxima do limite"
              description="As cotas conhecidas estão abaixo dos limites de atenção. Valores indisponíveis continuam identificados como indisponíveis, sem presunção de 100%."
              className="py-8"
            />
          </Card>
        )}
      </section>

      {data.providers.some((provider) => provider.limits.length > 0) ? (
        <section>
          <SectionHeading
            title="Cotas por provedor"
            description="Anéis circulares com os percentuais reais de cada limite. Cotas compartilhadas aparecem como um único anel; limites diferentes nunca são combinados."
            actions={
              <Button asChild size="sm" variant="ghost">
                <Link to="/quotas">
                  Abrir cotas
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </Button>
            }
          />
          <ProviderRingsGrid providers={data.providers} onOpenQuotas={() => navigate("/quotas")} />
        </section>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Provedores</CardTitle>
              <div className="mt-1 text-[11px] text-ink-muted">Uso observado hoje e estado de cada conexão.</div>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link to="/providers">
                Gerenciar
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1 pt-3">
            {providersByUsage.length ? (
              providersByUsage.map((provider) => (
                <Link
                  key={provider.id}
                  to={providerPath(provider.id)}
                  className="group flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-ink/[0.035]"
                >
                  <ProviderAvatar providerID={provider.id} name={provider.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[12px] font-medium text-ink-soft">{provider.name}</span>
                      {provider.credentialMissing ? (
                        <ShieldAlert className="h-3 w-3 shrink-0 text-warning" />
                      ) : null}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-faint">
                      <StatusDot tone={provider.connection === "connected" ? "success" : provider.connection === "error" ? "danger" : "neutral"} />
                      <span className="truncate">
                        {provider.adapterName} · {provider.modelCount} modelos
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-ink-soft tabular">{formatCompact(provider.usageToday.totalTokens)} tokens</div>
                    <div className="mt-0.5 text-[9px] text-ink-faint tabular">{formatNumber(provider.usageToday.requests)} req.</div>
                  </div>
                  <StateBadge state={provider.quotaState} className="hidden sm:inline-flex" />
                  <ArrowUpRight className="h-3.5 w-3.5 text-ink-faint opacity-0 transition-opacity group-hover:opacity-100" />
                </Link>
              ))
            ) : (
              <EmptyStrip icon={Layers} title="Nenhum provedor detectado" description="Abra o OpenCode Desktop para que o catálogo real seja carregado." />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Modelos mais usados</CardTitle>
              <div className="mt-1 text-[11px] text-ink-muted">Ranking por tokens observados no histórico importado.</div>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link to="/models">
                Todos os modelos
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="pt-3">
            {topModels.length ? (
              <div className="space-y-2.5">
                {topModels.map((model, index) => (
                  <Link
                    key={model.key}
                    to={modelPath(model.providerID, model.modelID)}
                    className="group block rounded-lg px-2 py-1.5 transition-colors hover:bg-ink/[0.035]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-4 text-right font-mono text-[10px] text-ink-faint">{index + 1}</span>
                      <ProviderAvatar providerID={model.providerID} name={model.providerName} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[12px] text-ink-soft group-hover:text-ink">{model.name}</span>
                          {model.freeTier ? (
                            <Badge variant="success" className="px-1.5 py-0 text-[8px] tracking-normal">
                              grátis
                            </Badge>
                          ) : null}
                        </div>
                        <div className="truncate text-[10px] text-ink-faint">{model.providerName}</div>
                      </div>
                      <div className="shrink-0 text-right text-[10px] text-ink-muted tabular">
                        {formatCompact(model.usage.totalTokens)}
                        <div className="text-[9px] text-ink-faint">{formatNumber(model.usage.requests)} req.</div>
                      </div>
                    </div>
                    <div className="ml-[26px] mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                      <div
                        className={cn("h-full rounded-full", MODEL_BAR[index % MODEL_BAR.length])}
                        style={{ width: `${Math.max(3, (model.usage.totalTokens / maxModelTokens) * 100)}%` }}
                      />
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyStrip icon={Sparkles} title="Nenhum modelo utilizado ainda" description="O ranking usa apenas mensagens reais com telemetria de tokens." />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Atividade recente</CardTitle>
              <div className="mt-1 text-[11px] text-ink-muted">Eventos reais do OpenCode, consultas de cota e alertas.</div>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link to="/activity">
                Linha do tempo
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="pt-3">
            {data.recentActivity.length ? (
              <div className="space-y-0">
                {data.recentActivity.slice(0, 8).map((event, index) => (
                  <div key={event.id} className="relative flex gap-3 pb-3 last:pb-0">
                    {index < Math.min(7, data.recentActivity.length - 1) ? (
                      <span className="absolute left-[5px] top-4 h-full w-px bg-line" aria-hidden />
                    ) : null}
                    <span className={cn("relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-[3px] border-canvas", severityDot(event.severity))} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[11px] font-medium text-ink-soft">{event.title}</span>
                        <span className="shrink-0 text-[9px] text-ink-faint">{formatRelative(event.at, now)}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9px] text-ink-faint">
                        <span className={severityText(event.severity)}>{ACTIVITY_LABEL[event.kind]}</span>
                        <span className="text-ink-faint/40">·</span>
                        <span>{SOURCE_LABEL[event.source]}</span>
                        {event.providerID ? (
                          <>
                            <span className="text-ink-faint/40">·</span>
                            <span className="truncate">{event.providerID}</span>
                          </>
                        ) : null}
                      </div>
                      {event.detail ? <div className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-ink-faint">{event.detail}</div> : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyStrip icon={Radio} title="Sem atividade registrada" description="Os eventos aparecem quando o OpenCode emite atualizações reais." />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Alertas</CardTitle>
              <div className="mt-1 text-[11px] text-ink-muted">
                {data.alertsUnread > 0 ? `${data.alertsUnread} não lido(s)` : "Tudo em dia"}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {alerts.length ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void run("read", () => api.markAlertsRead())}
                  loading={pendingKey === "read"}
                >
                  Marcar lidos
                </Button>
              ) : null}
              <Button asChild size="sm" variant="ghost">
                <Link to="/alerts">
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 pt-3">
            {alerts.length ? (
              alerts.map((alert) => (
                <div key={alert.id} className={cn("rounded-lg border px-3 py-2.5", alertTone(alert.severity))}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium">
                      {alert.severity === "error" ? (
                        <CircleAlert className="h-3.5 w-3.5" />
                      ) : alert.severity === "warning" ? (
                        <TriangleAlert className="h-3.5 w-3.5" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" />
                      )}
                      <span className="text-ink-soft">{alert.title}</span>
                    </div>
                    {!alert.read ? <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-current" /> : null}
                  </div>
                  <div className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-ink-muted">{alert.message}</div>
                  <div className="mt-1.5 text-[9px] text-ink-faint">{formatDateTime(alert.createdAt)}</div>
                </div>
              ))
            ) : (
              <EmptyStrip
                icon={CircleCheck}
                title="Nenhum alerta"
                description="Alertas são criados apenas quando um limite real cruza os patamares configurados."
                className="py-8"
              />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pb-1 text-[9px] text-ink-faint">
        <span className="inline-flex items-center gap-1">
          <Clock3 className="h-3 w-3" />
          Fuso {TIMEZONE}
        </span>
        <span>Gerado em {formatDateTime(data.generatedAt)}</span>
        <span>Histórico local, sem conteúdo de conversas</span>
        {data.monitoringPaused ? <span className="text-warning">Coleta pausada</span> : null}
      </div>
    </div>
  );
}

const MODEL_BAR = ["bg-chart-1", "bg-chart-2", "bg-chart-4", "bg-chart-3", "bg-chart-5"];

const HERO_TONE = {
  accent: "border-transparent bg-accent text-white",
  neon: "border-transparent bg-red-neon text-night",
  deep: "border-transparent bg-red-deep text-white",
  neutral: "border border-white/15 bg-white/[0.04] text-white",
} as const;

function HeroStat({
  icon: Icon,
  tone,
  label,
  value,
}: {
  icon: typeof Network;
  tone: keyof typeof HERO_TONE;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-2.5 py-1.5">
      <span className={cn("grid h-7 w-7 place-items-center rounded-lg border", HERO_TONE[tone])}>
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div className="leading-tight">
        <div className="text-[13px] font-extrabold tabular text-white">{value}</div>
        <div className="text-[9px] font-bold uppercase tracking-[0.08em] text-white/70">{label}</div>
      </div>
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-panel px-2.5 py-1.5">
      <div className="text-[9px] font-bold uppercase tracking-[0.08em] text-ink-faint">{label}</div>
      <div className="mt-0.5 text-[11px] font-bold text-ink-soft tabular">{value}</div>
    </div>
  );
}

function ReliabilityCount({ label, value, dot, wide }: { label: string; value: number; dot: string; wide?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2 rounded-lg border border-line bg-panel px-2.5 py-2", wide && "col-span-2")}>
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />
      <span className="flex-1 text-[10px] text-ink-muted">{label}</span>
      <span className="text-[11px] font-medium text-ink-soft tabular">{value}</span>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-7 w-56" />
        <Skeleton className="mt-2 h-3 w-[420px] max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="surface-card p-4">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="mt-3 h-6 w-28" />
            <Skeleton className="mt-3 h-2 w-32" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="surface-card p-5">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="mt-6 h-[268px] w-full" />
        </div>
        <div className="space-y-4">
          <div className="surface-card p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-6 h-24 w-full" />
          </div>
          <div className="surface-card p-5">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="mt-5 h-28 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
