import type {
  ActiveSessionInfo,
  AgentNode,
  AgentState,
  UsageTotals,
  WorkspaceData,
  WorkspaceEntity,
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

/**
 * Builds the Agent Workspace view strictly from observed OpenCode sessions.
 * A session is a task, not an agent. An agent/subagent is only claimed when
 * OpenCode reports an explicit agent identifier (and, for subagents, a parent
 * session). Without that evidence the role is "Agente não identificado".
 */
export class WorkspaceService {
  constructor(private readonly deps: WorkspaceDeps) {}

  getWorkspace(): WorkspaceData {
    const now = this.deps.now?.() ?? new Date();
    const active = this.deps.getActiveSessions();
    const nodes = new Map<string, AgentNode>();
    const activeIDs = new Set<string>();

    for (const session of active) {
      if (!session?.id || activeIDs.has(session.id)) continue;
      activeIDs.add(session.id);
      const live = this.deps.getSessionLiveState(session.id);
      const state = live === "idle" ? "waiting" : "working";
      const started = Date.parse(session.startedAt);
      const identity = identityFor(session);
      nodes.set(activeNodeID(session.id), {
        id: activeNodeID(session.id),
        sessionID: session.id,
        parentSessionID: session.parentID ?? null,
        agentID: session.agentID ?? null,
        entity: identity.entity,
        title: session.title ?? null,
        providerID: session.providerID,
        providerName: session.providerName,
        modelID: session.modelID,
        modelName: session.modelName,
        role: identity.role,
        roleSlug: identity.roleSlug,
        roleEvidence: identity.evidence,
        state,
        startedAt: session.startedAt,
        updatedAt: now.toISOString(),
        durationMs: Number.isFinite(started) ? Math.max(0, now.getTime() - started) : 0,
        tokens: session.tokens,
        source: "active",
      });
    }

    const recentNodes: AgentNode[] = [];
    for (const row of this.deps.db.listRecentSessions(40)) {
      // One real card per session: active sessions already own the card and
      // must not be duplicated by historical usage rows.
      if (!row.session_id || activeIDs.has(row.session_id)) continue;
      if (nodes.has(activeNodeID(row.session_id))) continue;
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
      const first = Date.parse(row.first_used_at);
      const last = Date.parse(row.last_used_at);
      const node: AgentNode = {
        id: activeNodeID(row.session_id),
        sessionID: row.session_id,
        parentSessionID: null,
        agentID: null,
        entity: "session",
        title: null,
        providerID: row.provider_id,
        providerName: this.deps.catalog.getProviderName(row.provider_id),
        modelID: row.model_id,
        modelName: this.deps.catalog.getModelName(row.provider_id, row.model_id),
        role: "Agente não identificado",
        roleSlug: "unknown",
        roleEvidence: "Histórico de uso não informa o agente desta sessão.",
        state: "done" as AgentState,
        startedAt: row.first_used_at,
        updatedAt: row.last_used_at,
        durationMs: Number.isFinite(first) && Number.isFinite(last) ? Math.max(0, last - first) : 0,
        tokens,
        source: "history",
      };
      nodes.set(node.id, node);
      recentNodes.push(node);
      if (recentNodes.length >= 24) break;
    }

    // Apply observed failure signals from the activity log once per session.
    const failures = this.failureSessions();
    for (const node of nodes.values()) {
      if (failures.has(node.sessionID) && node.state !== "working") {
        node.state = "failed";
      }
    }

    const activeNodes = [...nodes.values()].filter((node) => node.source === "active");
    const all = [...nodes.values()];
    const counts = {
      active: activeNodes.filter((node) => node.state === "working").length,
      idle: activeNodes.filter((node) => node.state === "waiting").length,
      completed: all.filter((node) => node.state === "done").length,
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
          ? "Sessões e tarefas via /api/session/active, eventos SSE e histórico SQLite somente leitura. Subagentes aparecem apenas quando há parentID real."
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

function activeNodeID(sessionID: string): string {
  return `session:${sessionID}`;
}

function identityFor(session: ActiveSessionInfo): {
  entity: WorkspaceEntity;
  role: string;
  roleSlug: string;
  evidence: string | null;
} {
  const agentID = typeof session.agentID === "string" ? session.agentID.trim() : "";
  const parentID = typeof session.parentID === "string" ? session.parentID.trim() : "";
  if (agentID) {
    return {
      entity: parentID ? "subagent" : "agent",
      role: agentID,
      roleSlug: slugify(agentID),
      evidence: parentID
        ? `agentID e parentID informados pelo OpenCode (${shortID(parentID)}).`
        : "agentID informado pelo OpenCode.",
    };
  }
  if (parentID) {
    return {
      entity: "subagent",
      role: "Agente não identificado",
      roleSlug: "unknown",
      evidence: `Sessão filha com parentID observado (${shortID(parentID)}), sem agentID informado.`,
    };
  }
  return {
    entity: "session",
    role: "Agente não identificado",
    roleSlug: "unknown",
    evidence: "Sessão observada sem agentID; o modelo ou o título não identificam um agente.",
  };
}

function slugify(value: string): string {
  const slug = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "agent";
}

function shortID(value: string): string {
  return value.length > 10 ? `${value.slice(0, 10)}…` : value;
}
