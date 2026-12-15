import type {
  ActiveSessionInfo,
  AgentNode,
  AgentState,
  UsageTotals,
  WorkspaceData,
  WorkspaceIntegration,
} from "../../shared/types";
import type { AppDatabase } from "../lib/database";
import type { CatalogService } from "./catalog";

export interface WorkspaceDeps {
  db: AppDatabase;
  catalog: CatalogService;
  getActiveSessions: () => ActiveSessionInfo[];
  getSessionLiveState: (sessionID: string) => "running" | "idle" | null;
  getClient: () => unknown;
  isPaused: () => boolean;
  now?: () => Date;
}

const ACTIVE_STATE: Record<string, AgentState> = {
  running: "working",
  idle: "waiting",
};

/**
 * Builds the Agent Workspace view strictly from observed OpenCode sessions.
 * No agent is invented: entries come from /api/session/active or from the
 * imported usage history of this machine.
 */
export class WorkspaceService {
  constructor(private readonly deps: WorkspaceDeps) {}

  getWorkspace(): WorkspaceData {
    const now = this.deps.now?.() ?? new Date();
    const active = this.deps.getActiveSessions();
    const activeIDs = new Set(active.map((session) => session.id));

    const activeNodes: AgentNode[] = active.map((session) => {
      const live = this.deps.getSessionLiveState(session.id);
      const state = ACTIVE_STATE[live ?? "running"] ?? "working";
      const started = Date.parse(session.startedAt);
      return {
        sessionID: session.id,
        title: session.title ?? null,
        providerID: session.providerID,
        providerName: session.providerName,
        modelID: session.modelID,
        modelName: session.modelName,
        role: roleFor(session.title, session.modelName).role,
        roleSlug: roleFor(session.title, session.modelName).slug,
        state,
        startedAt: session.startedAt,
        updatedAt: now.toISOString(),
        durationMs: Number.isFinite(started) ? Math.max(0, now.getTime() - started) : 0,
        tokens: session.tokens,
        source: "active",
      };
    });

    const recentNodes: AgentNode[] = this.deps.db
      .listRecentSessions(40)
      .filter((row) => !activeIDs.has(row.session_id))
      .slice(0, 24)
      .map((row) => {
        const tokens: UsageTotals = {
          requests: row.requests,
          inputTokens: row.input_tokens,
          outputTokens: row.output_tokens,
          reasoningTokens: row.reasoning_tokens,
          cacheReadTokens: row.cache_read_tokens,
          cacheWriteTokens: row.cache_write_tokens,
          totalTokens: row.total_tokens,
          costUsd: row.cost_usd,
          lastUsedAt: row.last_used_at,
        };
        const { role, slug } = roleFor(null, row.model_id);
        const first = Date.parse(row.first_used_at);
        const last = Date.parse(row.last_used_at);
        return {
          sessionID: row.session_id,
          title: null,
          providerID: row.provider_id,
          providerName: this.deps.catalog.getProviderName(row.provider_id),
          modelID: row.model_id,
          modelName: this.deps.catalog.getModelName(row.provider_id, row.model_id),
          role,
          roleSlug: slug,
          state: "done" as AgentState,
          startedAt: row.first_used_at,
          updatedAt: row.last_used_at,
          durationMs: Number.isFinite(first) && Number.isFinite(last) ? Math.max(0, last - first) : 0,
          tokens,
          source: "history" as const,
        };
      });

    // Apply observed failure signals from the activity log.
    const failures = this.failureSessions();
    for (const node of [...activeNodes, ...recentNodes]) {
      if (failures.has(node.sessionID) && node.state !== "working") {
        node.state = "failed";
      }
    }

    const all = [...activeNodes, ...recentNodes];
    const counts = {
      active: activeNodes.filter((node) => node.state === "working").length,
      idle: activeNodes.filter((node) => node.state !== "working").length + recentNodes.filter((node) => node.state === "done").length,
      completed: recentNodes.filter((node) => node.state === "done").length,
      failed: all.filter((node) => node.state === "failed").length,
      interrupted: all.filter((node) => node.state === "interrupted").length,
      total: all.length,
    };

    return {
      generatedAt: now.toISOString(),
      active: activeNodes,
      recent: recentNodes,
      counts,
      integrations: this.integrations(),
      monitoringPaused: this.deps.isPaused(),
    };
  }

  private failureSessions(): Set<string> {
    const sessions = new Set<string>();
    for (const event of this.deps.db.listActivity({ limit: 500, severity: "error" })) {
      if (event.sessionID) sessions.add(event.sessionID);
    }
    return sessions;
  }

  private integrations(): WorkspaceIntegration[] {
    const openCodeAvailable = Boolean(this.deps.getClient());
    return [
      {
        id: "opencode",
        label: "OpenCode Desktop",
        available: openCodeAvailable,
        telemetry: openCodeAvailable ? "full" : "none",
        detail: openCodeAvailable
          ? "Sessões ativas via /api/session/active, eventos SSE e histórico SQLite somente leitura."
          : "OpenCode não conectado. Nenhuma sessão é exibida sem dados reais.",
      },
      {
        id: "compatible-clients",
        label: "Outros clientes compatíveis",
        available: false,
        telemetry: "none",
        detail: "Nenhuma integração adicional configurada. A camada é extensível, mas não inventa agentes.",
      },
      {
        id: "external-agents",
        label: "Agentes externos / ferramentas",
        available: false,
        telemetry: "none",
        detail: "Sem telemetria de tarefas disponível para fontes externas nesta versão.",
      },
    ];
  }
}

function roleFor(title: string | null | undefined, modelName: string): { role: string; slug: string } {
  const haystack = `${title ?? ""} ${modelName}`.toLowerCase();
  const rules: Array<{ slug: string; role: string; match: RegExp }> = [
    { slug: "frontend", role: "Agente Frontend", match: /\b(front|ui|css|react|interface)\b/ },
    { slug: "backend", role: "Agente Backend", match: /\b(back|api|server|banco|database|sql)\b/ },
    { slug: "tests", role: "Agente de Testes", match: /\b(test|teste|qa|spec|coverage)\b/ },
    { slug: "research", role: "Agente de Pesquisa", match: /\b(pesquis|research|search|investig)\b/ },
    { slug: "review", role: "Agente de Revisão", match: /\b(review|revis|audit|auditor)\b/ },
    { slug: "docs", role: "Agente de Documentação", match: /\b(doc|document|readme|wiki)\b/ },
    { slug: "analysis", role: "Agente Analista", match: /\b(anal|metric|relat|dados)\b/ },
    { slug: "main", role: "Agente Principal", match: /\b(main|principal|lead|orquest|coord)\b/ },
  ];
  for (const rule of rules) {
    if (rule.match.test(haystack)) return { role: rule.role, slug: rule.slug };
  }
  return { role: "Agente de código", slug: "code" };
}