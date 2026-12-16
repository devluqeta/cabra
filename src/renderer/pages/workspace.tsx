import { useMemo, useState } from "react";
import {
  Activity,
  Bot,
  Building2,
  CircleDot,
  Clock3,
  Coins,
  Columns3,
  Cpu,
  LayoutGrid,
  ListTree,
  Pause,
  Radio,
  Timer,
  Waves,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PageHeader, SectionHeading } from "@/components/common/page-header";
import { EmptyStrip, ErrorNotice } from "@/components/common/feedback";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import { StatCard } from "@/components/common/stat-card";
import { Mascot } from "@/components/mascots/mascots";
import { useBootstrap, useWorkspace } from "@/hooks/use-api";
import { useNow } from "@/hooks/use-now";
import { formatCompact, formatRelative, formatUsd, modelPath, providerPath } from "@/lib/format";
import { errorMessage, cn } from "@/lib/utils";
import type { AgentNode, AgentState, MascotId } from "@shared/types";

type View = "office" | "list" | "kanban" | "timeline";

const VIEWS: Array<{ key: View; label: string; icon: typeof LayoutGrid }> = [
  { key: "office", label: "Escritório", icon: LayoutGrid },
  { key: "kanban", label: "Quadro", icon: Columns3 },
  { key: "list", label: "Lista", icon: ListTree },
  { key: "timeline", label: "Linha do tempo", icon: Waves },
];

const STATE_META: Record<AgentState, { label: string; variant: "success" | "warning" | "danger" | "info" | "accent" | "neutral"; dot: string }> = {
  idle: { label: "Ocioso", variant: "neutral", dot: "bg-ink-faint" },
  working: { label: "Trabalhando", variant: "success", dot: "bg-success" },
  analyzing: { label: "Analisando", variant: "accent", dot: "bg-accent" },
  tools: { label: "Executando ferramentas", variant: "accent", dot: "bg-accent" },
  waiting: { label: "Aguardando", variant: "warning", dot: "bg-warning" },
  done: { label: "Concluído", variant: "info", dot: "bg-info" },
  failed: { label: "Falhou", variant: "danger", dot: "bg-danger" },
  interrupted: { label: "Interrompido", variant: "warning", dot: "bg-warning" },
};

export function WorkspacePage() {
  const { data, isLoading, isError, error, refetch } = useWorkspace();
  const bootstrap = useBootstrap();
  const now = useNow(5_000);
  const [view, setView] = useState<View>("office");
  const mascots = bootstrap.data?.settings.mascots;

  const nodes = useMemo(() => (data ? [...data.active, ...data.recent] : []), [data]);

  function mascotFor(node: AgentNode): MascotId {
    const assigned = mascots?.roleAssignments?.[node.roleSlug];
    return assigned ?? mascots?.primary ?? "robot";
  }

  if (isError && !data) {
    return (
      <div>
        <PageHeader title="Agent Workspace" subtitle="Acompanhamento do escritório de agentes." />
        <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sessões reais do OpenCode"
        title="Agent Workspace"
        subtitle="Um escritório visual alimentado por sessões, modelos e eventos realmente observados. Nenhum agente é inventado quando não há atividade."
        actions={
          <div className="flex items-center gap-0.5 rounded-[9px] border border-line bg-panel p-0.5">
            {VIEWS.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setView(option.key)}
                  aria-pressed={view === option.key}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[10px] font-medium transition-colors",
                    view === option.key ? "bg-accent/12 text-accent" : "text-ink-faint hover:text-ink-soft",
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {option.label}
                </button>
              );
            })}
          </div>
        }
      />

      {data?.monitoringPaused ? (
        <div className="flex items-center gap-2 rounded-xl border border-warning/25 bg-warning/[0.06] px-4 py-3 text-[12px] text-warning">
          <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden />
          O monitoramento está pausado. Os agentes exibidos refletem o histórico observado, sem atualizações ao vivo.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Agentes ativos" value={String(data?.counts.active ?? 0)} icon={Radio} tone="success" hint="Sessões em execução" />
        <StatCard label="Aguardando" value={String(data?.counts.idle ?? 0)} icon={Timer} tone="warning" hint="Sessões ociosas ou recentes" />
        <StatCard label="Concluídos" value={String(data?.counts.completed ?? 0)} icon={Activity} tone="info" hint="Histórico observado" />
        <StatCard label="Falhas" value={String(data?.counts.failed ?? 0)} icon={Zap} tone={data?.counts.failed ? "danger" : "neutral"} hint="Erros registrados por sessão" />
      </div>

      {isLoading && !data ? (
        <div className="surface-card p-6 text-center text-[12px] text-ink-faint">Carregando sessões reais…</div>
      ) : nodes.length === 0 ? (
        <Card>
          <EmptyStrip
            icon={Building2}
            title="Escritório vazio"
            description="Abra o OpenCode Desktop e inicie uma sessão. O escritório é montado apenas a partir de sessões e eventos reais, sem personagens fictícios."
            className="py-12"
          />
        </Card>
      ) : (
        <>
          {view === "office" ? <OfficeView nodes={nodes} mascotFor={mascotFor} animations={mascots?.animations ?? true} /> : null}
          {view === "kanban" ? <KanbanView nodes={nodes} mascotFor={mascotFor} /> : null}
          {view === "list" ? <ListView nodes={nodes} mascotFor={mascotFor} /> : null}
          {view === "timeline" ? <TimelineView nodes={nodes} now={now} /> : null}
        </>
      )}

      <section>
        <SectionHeading title="Integrações de agentes" description="Somente fontes com integração real são monitoradas; as demais são declaradas explicitamente." />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(data?.integrations ?? []).map((integration) => (
            <Card key={integration.id}>
              <CardContent className="pt-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12px] font-medium text-ink-soft">
                    <Bot className="h-4 w-4 text-accent" />
                    {integration.label}
                  </div>
                  <Badge variant={integration.available ? "success" : "neutral"} dot>
                    {integration.available ? "disponível" : "sem telemetria"}
                  </Badge>
                </div>
                <div className="mt-2 text-[10px] leading-relaxed text-ink-faint">{integration.detail}</div>
                <div className="mt-2 flex items-center gap-1.5 text-[9px] uppercase tracking-[0.1em] text-ink-faint">
                  <CircleDot className="h-2.5 w-2.5" /> cobertura: {integration.telemetry}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}

function OfficeView({
  nodes,
  mascotFor,
  animations,
}: {
  nodes: AgentNode[];
  mascotFor: (node: AgentNode) => MascotId;
  animations: boolean;
}) {
  return (
    <div>
      <SectionHeading title="Escritório principal" description="Cada mesa representa uma sessão real acompanhada em tempo real." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {nodes.map((node) => {
          const meta = STATE_META[node.state];
          return (
            <Card key={`${node.source}-${node.sessionID}`} className={cn("overflow-hidden", node.state === "working" && "border-accent/40")}>
              <div className="relative overflow-hidden border-b border-line bg-panel px-4 pb-3 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={cn("h-2 w-2 rounded-full", meta.dot, node.state === "working" && "live-dot")} />
                    <span className="text-[11px] font-medium text-ink">{node.role}</span>
                  </div>
                  <Badge variant={meta.variant} dot>
                    {meta.label}
                  </Badge>
                </div>
                <div className="mt-3 flex items-end gap-3">
                  <Mascot id={mascotFor(node)} state={mascotStateFor(node.state)} size={92} animate={animations} />
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="truncate text-[12px] font-medium text-ink-soft">{node.modelName}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-faint">
                      <ProviderAvatar providerID={node.providerID} name={node.providerName} size="xs" />
                      <span className="truncate">{node.providerName}</span>
                    </div>
                    <div className="mt-1.5 font-mono text-[9px] text-ink-faint">sessão {node.sessionID.slice(0, 10)}…</div>
                  </div>
                </div>
              </div>
              <CardContent className="pt-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <MiniStat label="Tokens" value={formatCompact(node.tokens.totalTokens)} />
                  <MiniStat label="Req." value={formatCompact(node.tokens.requests)} />
                  <MiniStat label="Duração" value={formatDuration(node.durationMs)} />
                </div>
                <div className="mt-3 flex items-center justify-between text-[10px] text-ink-faint">
                  <span className="inline-flex items-center gap-1">
                    <Clock3 className="h-3 w-3" /> {node.state === "working" ? "início" : "último uso"} {formatRelative(node.state === "working" ? node.startedAt : node.updatedAt)}
                  </span>
                  <Link to={modelPath(node.providerID, node.modelID)} className="text-ink-muted hover:text-ink">
                    ver modelo
                  </Link>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function KanbanView({ nodes, mascotFor }: { nodes: AgentNode[]; mascotFor: (node: AgentNode) => MascotId }) {
  const columns: Array<{ key: string; label: string; states: AgentState[] }> = [
    { key: "active", label: "Em execução", states: ["working", "analyzing", "tools"] },
    { key: "waiting", label: "Aguardando", states: ["waiting", "idle"] },
    { key: "done", label: "Concluídos", states: ["done"] },
    { key: "issues", label: "Falhas", states: ["failed", "interrupted"] },
  ];
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {columns.map((column) => {
        const items = nodes.filter((node) => column.states.includes(node.state));
        return (
          <div
            key={column.key}
            className={cn(
              "rounded-xl border p-2.5",
              column.key === "active" ? "border-accent/30 bg-accent/[0.03]" : "border-line bg-panel",
            )}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-faint">{column.label}</span>
              <Badge variant={column.key === "active" ? "accent" : "outline"} className="px-1.5 py-0 text-[9px]">
                {items.length}
              </Badge>
            </div>
            <div className="space-y-2">
              {items.length ? (
                items.map((node) => {
                  const meta = STATE_META[node.state];
                  const running = node.state === "working" || node.state === "analyzing" || node.state === "tools";
                  return (
                    <div
                      key={`${node.source}-${node.sessionID}`}
                      className={cn("rounded-lg border bg-surface p-2.5", running ? "border-accent/40" : "border-line")}
                    >
                      <div className="flex items-center gap-2">
                        <Mascot id={mascotFor(node)} state={mascotStateFor(node.state)} size={34} animate={false} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-medium text-ink-soft">{node.role}</div>
                          <div className="truncate text-[9px] text-ink-faint">{node.modelName}</div>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <Badge variant={meta.variant} dot className="px-1.5 py-0 text-[8px]">
                          {meta.label}
                        </Badge>
                        <span className="text-[9px] text-ink-faint tabular">{formatCompact(node.tokens.totalTokens)} tok</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-lg border border-dashed border-line/70 px-2 py-6 text-center text-[10px] text-ink-faint">vazio</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ListView({ nodes, mascotFor }: { nodes: AgentNode[]; mascotFor: (node: AgentNode) => MascotId }) {
  return (
    <Card>
      <CardHeader>
        <span className="text-[12px] font-medium text-ink">Agentes observados</span>
      </CardHeader>
      <CardContent className="divide-y divide-line/60 pt-0">
        {nodes.map((node) => {
          const meta = STATE_META[node.state];
          return (
            <div key={`${node.source}-${node.sessionID}`} className="flex items-center gap-3 py-2.5">
              <Mascot id={mascotFor(node)} state={mascotStateFor(node.state)} size={36} animate={false} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[12px] text-ink-soft">{node.role}</span>
                  <Badge variant={meta.variant} dot className="px-1.5 py-0 text-[8px]">
                    {meta.label}
                  </Badge>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-faint">
                  <ProviderAvatar providerID={node.providerID} name={node.providerName} size="xs" />
                  <span className="truncate">{node.modelName}</span>
                  <span className="text-ink-faint/50">·</span>
                  <span className="font-mono">{node.sessionID.slice(0, 10)}…</span>
                </div>
              </div>
              <div className="hidden text-right text-[10px] text-ink-muted sm:block">
                <div className="tabular">{formatCompact(node.tokens.totalTokens)} tokens</div>
                <div className="text-[9px] text-ink-faint">{formatDuration(node.durationMs)}</div>
              </div>
              <Link to={providerPath(node.providerID)} className="text-[10px] text-ink-faint hover:text-ink">
                detalhe
              </Link>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function TimelineView({ nodes, now }: { nodes: AgentNode[]; now: number }) {
  const ordered = [...nodes].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return (
    <Card>
      <CardContent className="pt-4">
        <div className="space-y-0">
          {ordered.map((node, index) => {
            const meta = STATE_META[node.state];
            return (
              <div key={`${node.source}-${node.sessionID}`} className="relative flex gap-3 pb-4 last:pb-0">
                {index < ordered.length - 1 ? <span className="absolute left-[5px] top-4 h-full w-px bg-line" aria-hidden /> : null}
                <span className={cn("relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-[3px] border-canvas", meta.dot)} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[11px] font-medium text-ink-soft">{node.role}</span>
                    <span className="text-[9px] text-ink-faint">{formatRelative(node.updatedAt, now)}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-ink-faint">
                    <span className={cn("inline-flex items-center gap-1", meta.dot.replace("bg-", "text-"))}>{meta.label}</span>
                    <span>·</span>
                    <span>{node.providerName}</span>
                    <span>·</span>
                    <span className="truncate">{node.modelName}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Cpu className="h-2.5 w-2.5" /> {formatCompact(node.tokens.totalTokens)}
                    </span>
                    {node.tokens.costUsd > 0 ? (
                      <span className="inline-flex items-center gap-1">
                        <Coins className="h-2.5 w-2.5" /> {formatUsd(node.tokens.costUsd)}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line/70 bg-panel px-2 py-1.5">
      <div className="text-[8px] uppercase tracking-[0.08em] text-ink-faint">{label}</div>
      <div className="mt-0.5 text-[11px] text-ink-soft tabular">{value}</div>
    </div>
  );
}

function mascotStateFor(state: AgentState) {
  switch (state) {
    case "working":
    case "tools":
      return "working" as const;
    case "analyzing":
      return "thinking" as const;
    case "waiting":
    case "idle":
      return "waiting" as const;
    case "done":
      return "celebrating" as const;
    case "failed":
    case "interrupted":
      return "error" as const;
    default:
      return "idle" as const;
  }
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}