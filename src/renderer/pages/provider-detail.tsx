import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  CircleAlert,
  Clock3,
  ExternalLink,
  KeyRound,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Wifi,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip } from "@/components/ui/tooltip";
import { PageHeader, SectionHeading } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyStrip, ErrorNotice, InfoTip } from "@/components/common/feedback";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import { ReliabilityBadge, StateBadge, StatusDot } from "@/components/common/status";
import { QuotaInspector, QuotaMeter } from "@/components/quota/quota-meter";
import { UsageAreaChart } from "@/components/charts/usage-chart";
import { ActivityTimeline } from "@/components/activity/activity-timeline";
import { ModelList } from "@/components/model/model-list";
import { CredentialCard } from "@/components/provider/credential-card";
import { ManualLimitsCard } from "@/components/provider/manual-limits-card";
import { GenericAdapterCard } from "@/components/provider/generic-adapter-card";
import { useActivity, useProvider } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { useNow } from "@/hooks/use-now";
import { useUiStore } from "@/store/ui";
import { api } from "@/lib/api";
import {
  TIMEZONE,
  formatCompact,
  formatDateTime,
  formatNumber,
  formatRelative,
  formatUsd,
  sumSeries,
} from "@/lib/format";
import { badgeVariantForTone, chipToneClass } from "@/lib/tone";
import { cn, errorMessage } from "@/lib/utils";
import { PROVIDER_CONNECTION_META, RELIABILITY_TONE, providerConnectionTone } from "@shared/semantics";
import type { AccountFact, QuotaLimit } from "@shared/types";

const TABS = [
  { value: "overview", label: "Visão geral" },
  { value: "models", label: "Modelos" },
  { value: "quotas", label: "Cotas" },
  { value: "activity", label: "Atividade" },
  { value: "settings", label: "Configuração" },
];

export function ProviderDetailPage() {
  const { providerID = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") ?? "overview";
  const period = useUiStore((state) => state.period);
  const now = useNow(10_000);
  const { data: provider, isLoading, isError, error, refetch } = useProvider(providerID, period);
  const { data: activity } = useActivity({ providerID, limit: 120 });
  const { run, pendingKey } = useAsyncAction();
  const [inspected, setInspected] = useState<QuotaLimit | null>(null);
  const [modelSearch, setModelSearch] = useState("");

  const filteredModels = useMemo(() => {
    const term = modelSearch.trim().toLowerCase();
    if (!provider) return [];
    if (!term) return provider.models;
    return provider.models.filter(
      (model) => model.name.toLowerCase().includes(term) || model.modelID.toLowerCase().includes(term),
    );
  }, [modelSearch, provider]);

  if (isError && !provider) {
    return (
      <div>
        <PageHeader title="Provedor" subtitle="Detalhe do provedor detectado no OpenCode." />
        <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
      </div>
    );
  }

  if (isLoading && !provider) return <ProviderDetailSkeleton />;

  if (!provider) {
    return (
      <Card>
        <EmptyStrip
          icon={CircleAlert}
          title="Provedor não encontrado"
          description="O provedor pode ter sido removido do OpenCode ou o identificador é inválido."
          action={
            <Button asChild variant="secondary" size="sm">
              <Link to="/providers">Voltar aos provedores</Link>
            </Button>
          }
        />
      </Card>
    );
  }

  const totals = sumSeries(provider.series);
  const providerTone = providerConnectionTone(provider.connection);

  return (
    <div className="space-y-5">
      <Link
        to="/providers"
        className="inline-flex items-center gap-1.5 text-[11px] text-ink-faint transition-colors hover:text-ink-soft"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Provedores
      </Link>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <ProviderAvatar providerID={provider.id} name={provider.name} size="lg" className="h-12 w-12 rounded-[14px] text-[13px]" />
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.15em] text-accent">Provedor</div>
            <h1 className="mt-0.5 truncate font-display text-[26px] font-semibold tracking-[-0.03em] text-ink">{provider.name}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">{provider.adapterName}</Badge>
              <Badge variant={badgeVariantForTone(providerTone)} dot>
                {PROVIDER_CONNECTION_META[provider.connection].label}
              </Badge>
              {provider.observedOnly ? <Badge variant="info">somente observado</Badge> : null}
              {provider.sharedQuota ? (
                <Badge variant="accent" className="gap-1">
                  <Layers className="h-2.5 w-2.5" />
                  cota compartilhada
                </Badge>
              ) : null}
              <ReliabilityBadge reliability={provider.reliability} />
              {provider.quotaStale ? <Badge variant="warning">cota desatualizada</Badge> : null}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-9 items-center gap-2 rounded-[9px] border border-line bg-ink/[0.025] px-3 text-[11px] text-ink-muted">
            <span>Monitorar</span>
            <Switch
              checked={provider.monitoring}
              onCheckedChange={(checked) =>
                void run(`monitor:${provider.id}`, () => api.setProviderMonitoring(provider.id, checked))
              }
              aria-label="Monitorar provedor"
            />
          </label>
          <Button variant="secondary" size="sm" onClick={() => void run("sync", () => api.syncNow())} loading={pendingKey === "sync"}>
            <RefreshCw className="h-3.5 w-3.5" />
            Sincronizar
          </Button>
          {provider.officialPanelURL ? (
            <Button variant="secondary" size="sm" onClick={() => void run("panel", () => api.openExternal(provider.officialPanelURL ?? ""), { silentSuccess: true })}>
              <ExternalLink className="h-3.5 w-3.5" />
              Painel oficial
            </Button>
          ) : null}
        </div>
      </div>

      <Tabs value={tab} onValueChange={(value) => setSearchParams(value === "overview" ? {} : { tab: value }, { replace: true })}>
        <TabsList className="h-9 w-full justify-start overflow-x-auto sm:w-auto">
          {TABS.map((item) => (
            <TabsTrigger key={item.value} value={item.value}>
              {item.label}
              {item.value === "models" ? <span className="text-[9px] text-ink-faint">{provider.models.length}</span> : null}
              {item.value === "quotas" ? <span className="text-[9px] text-ink-faint">{provider.limits.length}</span> : null}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard label="Requisições no período" value={formatNumber(totals.requests)} hint={`Hoje: ${formatNumber(provider.usageToday.requests)}`} />
            <StatCard label="Tokens no período" value={formatCompact(totals.totalTokens)} hint={`Hoje: ${formatCompact(provider.usageToday.totalTokens)}`} />
            <StatCard label="Custo no período" value={formatUsd(totals.costUsd)} hint="Custo informado pelo OpenCode" />
            <StatCard
              label="Cotas conhecidas"
              value={formatNumber(provider.limits.length)}
              hint={`${provider.limits.filter((limit) => limit.reliability === "official").length} oficiais`}
              icon={KeyRound}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Uso no período</CardTitle>
                  <div className="mt-1 text-[11px] text-ink-muted">Somente mensagens reais importadas do OpenCode.</div>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                {totals.requests > 0 ? (
                  <UsageAreaChart data={provider.series} metric="tokens" height={250} />
                ) : (
                  <EmptyStrip
                    icon={Sparkles}
                    title="Nenhum uso neste período"
                    description="Escolha outro período ou utilize este provedor no OpenCode para gerar telemetria."
                    className="min-h-[250px]"
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Conexão</CardTitle>
                  <div className="mt-1 text-[11px] text-ink-muted">Informações obtidas do OpenCode local.</div>
                </div>
                <Tooltip content={provider.baseURL ?? "Endereço não declarado"}>
                  <StatusDot
                    tone={providerTone}
                    pulse={provider.connection === "connected"}
                  />
                </Tooltip>
              </CardHeader>
              <CardContent className="pt-4">
                <dl className="space-y-2.5 text-[11px]">
                  <InfoRow label="Adaptador" value={`${provider.adapterName} (${provider.adapterID})`} />
                  <InfoRow label="Ativação" value={provider.activation} />
                  <InfoRow label="Integração" value={provider.integrationID ?? "—"} mono />
                  <InfoRow label="Pacote" value={provider.package ?? "—"} mono />
                  <InfoRow label="Base URL" value={provider.baseURL ?? "—"} mono />
                  <InfoRow label="Última sincronização" value={provider.lastSyncAt ? formatRelative(provider.lastSyncAt, now) : "Ainda não houve"} />
                  <InfoRow label="Último uso" value={provider.lastUsedAt ? formatDateTime(provider.lastUsedAt) : "Nunca observado"} />
                  <InfoRow label="Chave" value={provider.credential.linked ? provider.credential.masked ?? "protegida" : "não vinculada"} />
                  <InfoRow label="Cota" value={provider.quotaState === "unknown" ? "não informada" : provider.quotaState} />
                </dl>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-line/70 pt-3">
                  <Button asChild size="sm" variant="ghost">
                    <Link to="/diagnostics">Ver diagnóstico</Link>
                  </Button>
                  <Button asChild size="sm" variant="ghost">
                    <Link to={`/models?provider=${encodeURIComponent(provider.id)}`}>Modelos</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {provider.activeSessions.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Sessões ativas</CardTitle>
                <Badge variant="success" dot>
                  em execução
                </Badge>
              </CardHeader>
              <CardContent className="grid gap-2 pt-3 sm:grid-cols-2">
                {provider.activeSessions.map((session) => (
                  <div key={session.id} className="rounded-lg border border-line bg-ink/[0.015] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-medium text-ink-soft">{session.modelName}</span>
                      <span className="shrink-0 text-[9px] text-ink-faint">{formatRelative(session.startedAt, now)}</span>
                    </div>
                    <div className="mt-1 text-[9px] font-mono text-ink-faint">sessão {session.id.slice(0, 10)}</div>
                    <div className="mt-2 flex gap-3 text-[10px] text-ink-muted">
                      <span>{formatCompact(session.tokens.totalTokens)} tokens</span>
                      <span>{formatNumber(session.tokens.requests)} req.</span>
                      <span>{formatUsd(session.tokens.costUsd)}</span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <section>
            <SectionHeading
              title="Cotas do provedor"
              description="Medidores independentes. Um percentual só existe quando a fonte informa usado e limite."
              actions={
                <Button asChild size="sm" variant="ghost">
                  <Link to="/quotas">
                    Todas as cotas
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </Button>
              }
            />
            {provider.limits.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {provider.limits.map((limit) => (
                  <QuotaMeter key={limit.key} limit={limit} onSelect={setInspected} />
                ))}
              </div>
            ) : (
              <Card>
                <EmptyStrip
                  icon={ShieldAlert}
                  title="Quota não disponível para consulta automática"
                  description={
                    provider.notes[0] ??
                    "Este provedor não declara cota restante em um endpoint oficial. O uso observado continua disponível, sem presunção de disponibilidade."
                  }
                  action={
                    <Button size="sm" variant="secondary" onClick={() => setSearchParams({ tab: "settings" })}>
                      Configurar limite manual
                    </Button>
                  }
                />
              </Card>
            )}
          </section>

          {provider.accountFacts.length ? (
            <section>
              <SectionHeading title="Fatos da conta" description="Valores retornados diretamente pela fonte, sem cálculos." />
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {provider.accountFacts.map((fact) => (
                  <AccountFactCard key={fact.key} fact={fact} />
                ))}
              </div>
            </section>
          ) : null}

          {provider.workspace && (provider.workspace.budgets.length || provider.workspace.go?.length) ? (
            <section>
              <SectionHeading
                title="Workspace OpenCode"
                description="Limites do workspace consultados na API local, quando declarados."
              />
              <div className="grid gap-3 md:grid-cols-2">
                {[...provider.workspace.budgets, ...(provider.workspace.go ?? [])].map((limit) => (
                  <QuotaMeter key={limit.key} limit={limit} onSelect={setInspected} />
                ))}
              </div>
            </section>
          ) : null}

          {provider.notes.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Notas do adaptador</CardTitle>
                <Badge variant="outline">fonte</Badge>
              </CardHeader>
              <CardContent className="pt-3">
                <ul className="space-y-1.5">
                  {provider.notes.map((note, index) => (
                    <li key={index} className="flex gap-2 text-[11px] leading-relaxed text-ink-muted">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-ink-faint" />
                      {note}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          {provider.errors.length ? <ProviderErrors errors={provider.errors} /> : null}

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Modelos recentes</CardTitle>
                  <div className="mt-1 text-[11px] text-ink-muted">Os seis modelos com mais uso observado.</div>
                </div>
                <Button asChild size="sm" variant="ghost">
                  <Link to={`?tab=models`}>Ver todos</Link>
                </Button>
              </CardHeader>
              <CardContent className="pt-2">
                <ModelList models={[...provider.models].sort((a, b) => b.usage.totalTokens - a.usage.totalTokens).slice(0, 6)} showProvider={false} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Atividade recente</CardTitle>
                  <div className="mt-1 text-[11px] text-ink-muted">Somente eventos deste provedor.</div>
                </div>
                <Button asChild size="sm" variant="ghost">
                  <Link to={`?tab=activity`}>Ver tudo</Link>
                </Button>
              </CardHeader>
              <CardContent className="pt-3">
                <ActivityTimeline events={(activity ?? []).slice(0, 7)} showProvider={false} emptyTitle="Sem eventos deste provedor" />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="models" className="mt-4">
          <Card>
            <CardHeader className="flex-wrap gap-3">
              <div>
                <CardTitle>Modelos do provedor</CardTitle>
                <div className="mt-1 text-[11px] text-ink-muted">
                  {provider.modelCount} registrados · {provider.observedModelCount} com uso observado
                </div>
              </div>
              <div className="relative w-full sm:w-[260px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                <Input
                  value={modelSearch}
                  onChange={(event) => setModelSearch(event.target.value)}
                  placeholder="Buscar neste provedor…"
                  className="h-8 pl-8 text-[12px]"
                />
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              <ModelList
                models={filteredModels}
                showProvider={false}
                emptyTitle="Nenhum modelo corresponde à busca"
                emptyDescription="O catálogo vem diretamente do OpenCode e inclui modelos apenas observados no histórico."
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="quotas" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-ink-faint">
            <span>Confiabilidade:</span>
            {(["official", "header", "estimated", "manual", "unavailable"] as const).map((reliability) => (
              <span key={reliability} className={cn("rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide", chipToneClass[RELIABILITY_TONE[reliability]])}>
                {reliability === "official" ? "Oficial" : reliability === "header" ? "Cabeçalho" : reliability === "estimated" ? "Estimado" : reliability === "manual" ? "Manual" : "Indisponível"}
              </span>
            ))}
          </div>
          {provider.limits.length ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {provider.limits.map((limit) => (
                <QuotaMeter key={limit.key} limit={limit} onSelect={setInspected} />
              ))}
            </div>
          ) : (
            <Card>
              <EmptyStrip
                icon={ShieldAlert}
                title="Quota não disponível para consulta automática"
                description="Nenhum endpoint oficial ou cabeçalho declarou um limite utilizável. O app não presume que a cota esteja em 100%."
              />
            </Card>
          )}
          {provider.manualLimits.length ? (
            <div>
              <SectionHeading title="Limites manuais" description="Referências configuradas por você, marcadas como MANUAL." />
              <div className="grid gap-3 md:grid-cols-2">
                {provider.manualLimits.map((limit) => (
                  <div key={limit.id} className="rounded-xl border border-line bg-ink/[0.015] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-ink-soft">{limit.type}</span>
                      <ReliabilityBadge reliability="manual" />
                    </div>
                    <div className="mt-2 text-[19px] font-semibold text-ink tabular">
                      {limit.total.toLocaleString("pt-BR")} <span className="text-[10px] font-normal text-ink-faint">{limit.unit}</span>
                    </div>
                    <div className="mt-1 text-[10px] text-ink-faint">
                      {limit.period} · {limit.modelID ?? "provedor inteiro"} · {limit.resetAt ? `reset ${formatDateTime(limit.resetAt)}` : "reset não informado"}
                    </div>
                    {limit.notes ? <div className="mt-1.5 text-[10px] text-ink-muted">{limit.notes}</div> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {provider.accountFacts.length ? (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {provider.accountFacts.map((fact) => (
                <AccountFactCard key={fact.key} fact={fact} />
              ))}
            </div>
          ) : null}
          {provider.errors.length ? <ProviderErrors errors={provider.errors} /> : null}
        </TabsContent>

        <TabsContent value="activity" className="mt-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Atividade do provedor</CardTitle>
                <div className="mt-1 text-[11px] text-ink-muted">Eventos reais do OpenCode, consultas de cota, alertas e falhas.</div>
              </div>
              <Badge variant="neutral">{activity?.length ?? 0} eventos</Badge>
            </CardHeader>
            <CardContent className="pt-4">
              <ActivityTimeline
                events={activity ?? []}
                showProvider={false}
                emptyTitle="Nenhuma atividade deste provedor"
                emptyDescription="A linha do tempo é preenchida por eventos reais, sem dados simulados."
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Configuração do provedor</CardTitle>
                <div className="mt-1 text-[11px] text-ink-muted">Essas opções não alteram a configuração do OpenCode.</div>
              </div>
              <Badge variant={provider.monitoring ? "success" : "neutral"}>{provider.monitoring ? "monitorando" : "monitoramento desativado"}</Badge>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex items-center gap-3">
                  <Switch
                    checked={provider.monitoring}
                    onCheckedChange={(checked) =>
                      void run(`monitor:${provider.id}`, () => api.setProviderMonitoring(provider.id, checked))
                    }
                    aria-label="Monitorar provedor"
                  />
                  <span>
                    <span className="block text-[12px] text-ink-soft">Monitorar este provedor</span>
                    <span className="mt-0.5 block text-[10px] text-ink-faint">
                      Desativar interrompe consultas de cota para este provedor, sem afetar o OpenCode.
                    </span>
                  </span>
                </label>
                <div className="text-[10px] text-ink-faint">
                  ID: <span className="font-mono text-ink-muted">{provider.id}</span>
                </div>
              </div>
              <div className="mt-4 grid gap-2 border-t border-line/70 pt-4 text-[10px] sm:grid-cols-3">
                <InfoRow label="Ativação" value={provider.activation} />
                <InfoRow label="Somente observado" value={provider.observedOnly ? "sim" : "não"} />
                <InfoRow label="Cota compartilhada" value={provider.sharedQuota ? "sim" : "não"} />
                <InfoRow label="Fuso" value={TIMEZONE} />
                <InfoRow label="Último uso" value={provider.lastUsedAt ? formatDateTime(provider.lastUsedAt) : "nunca"} />
                <InfoRow label="Modelos" value={`${provider.modelCount} registrados`} />
              </div>
            </CardContent>
          </Card>

          <CredentialCard provider={provider} />
          <ManualLimitsCard provider={provider} />
          <GenericAdapterCard provider={provider} />

          {provider.notes.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Observações do adaptador</CardTitle>
              </CardHeader>
              <CardContent className="pt-3">
                <ul className="space-y-1.5">
                  {provider.notes.map((note, index) => (
                    <li key={index} className="flex gap-2 text-[11px] leading-relaxed text-ink-muted">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-ink-faint" />
                      {note}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>
      </Tabs>

      <QuotaInspector limit={inspected} open={Boolean(inspected)} onOpenChange={(open) => !open && setInspected(null)} />
    </div>
  );
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3">
      <dt className="shrink-0 text-ink-faint">{label}</dt>
      <dd className={cn("min-w-0 truncate text-right text-ink-soft", mono && "font-mono text-[10px]")}>{value}</dd>
    </div>
  );
}

function AccountFactCard({ fact }: { fact: AccountFact }) {
  return (
    <div className="rounded-xl border border-line bg-ink/[0.015] p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-ink-faint">{fact.label}</div>
        <ReliabilityBadge reliability={fact.reliability} withTooltip={false} className="px-1.5 py-0 text-[8px]" />
      </div>
      <div className="mt-1.5 break-words text-[15px] font-medium text-ink-soft tabular">{fact.value}</div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[9px] text-ink-faint">
        <span className="truncate">{fact.source}</span>
        <span className="text-ink-faint/40">·</span>
        <span>{formatDateTime(fact.observedAt)}</span>
        {fact.detail ? (
          <>
            <span className="text-ink-faint/40">·</span>
            <span>{fact.detail}</span>
          </>
        ) : null}
      </div>
    </div>
  );
}

function ProviderErrors({ errors }: { errors: Array<{ id: string; at: string; status?: number; message: string; source: string; retryAfter?: string }> }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-danger" />
          Erros registrados
        </CardTitle>
        <Badge variant="danger">{errors.length}</Badge>
      </CardHeader>
      <CardContent className="space-y-1.5 pt-3">
        {errors.slice(0, 8).map((error) => (
          <div key={error.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-danger/15 bg-danger/[0.04] px-3 py-2 text-[10px]">
            <span className="text-danger">{error.status ? `HTTP ${error.status}` : "falha"}</span>
            <span className="min-w-0 flex-1 truncate text-ink-muted">{error.message}</span>
            <span className="text-ink-faint">{error.source}</span>
            <span className="text-ink-faint/50">·</span>
            <span className="text-ink-faint">{formatDateTime(error.at)}</span>
            {error.retryAfter ? (
              <>
                <span className="text-ink-faint/50">·</span>
                <span className="text-ink-faint">retry {error.retryAfter}</span>
              </>
            ) : null}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function ProviderDetailSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-3 w-24" />
      <div className="flex items-center gap-3">
        <Skeleton className="h-12 w-12 rounded-[14px]" />
        <div className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-6 w-44" />
        </div>
      </div>
      <Skeleton className="h-9 w-full sm:w-[400px]" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="surface-card p-4">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="mt-3 h-6 w-28" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="surface-card p-5">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="mt-5 h-[250px] w-full" />
        </div>
        <div className="surface-card p-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-5 h-[220px] w-full" />
        </div>
      </div>
    </div>
  );
}
