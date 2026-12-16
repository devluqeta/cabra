import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppDatabase } from "../src/main/lib/database";
import { SettingsService } from "../src/main/services/settings";
import { WorkspaceService } from "../src/main/services/workspace";
import type { CatalogService } from "../src/main/services/catalog";
import type { ActiveSessionInfo } from "../src/shared/types";

const catalog = {
  getProviderName: (id: string) => (id === "openrouter" ? "OpenRouter" : id),
  getModelName: (providerID: string, modelID: string) => `${providerID}/${modelID}`,
} as unknown as CatalogService;

const EMPTY = { requests: 0, inputTokens: 0, outputTokens: 0, reasoningTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 0, costUsd: 0, lastUsedAt: null };

describe("Agent Workspace", () => {
  let dir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "occ-ws-"));
    db = new AppDatabase(path.join(dir, "ws.db"));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function service(active: ActiveSessionInfo[], liveState: "running" | "idle" | null = "running") {
    return new WorkspaceService({
      db,
      catalog,
      getActiveSessions: () => active,
      getSessionLiveState: () => liveState,
      getClient: () => ({}),
      isPaused: () => false,
    });
  }

  function seedHistory() {
    db.upsertUsageEvents([
      {
        id: "m1",
        session_id: "ses_frontend",
        provider_id: "openrouter",
        model_id: "code-model",
        variant: null,
        input_tokens: 100,
        output_tokens: 50,
        reasoning_tokens: 0,
        cache_read_tokens: 0,
        cache_write_tokens: 0,
        total_tokens: 150,
        cost_usd: 0.001,
        created_at: "2026-12-15T10:00:00.000Z",
        completed_at: "2026-12-15T10:01:00.000Z",
      },
      {
        id: "m2",
        session_id: "ses_tests",
        provider_id: "openrouter",
        model_id: "code-model",
        variant: null,
        input_tokens: 20,
        output_tokens: 10,
        reasoning_tokens: 0,
        cache_read_tokens: 0,
        cache_write_tokens: 0,
        total_tokens: 30,
        cost_usd: 0,
        created_at: "2026-12-15T09:00:00.000Z",
        completed_at: "2026-12-15T09:05:00.000Z",
      },
    ]);
  }

  it("monta o escritório apenas a partir de sessões reais", () => {
    seedHistory();
    const data = service([]).getWorkspace();
    expect(data.recent).toHaveLength(2);
    expect(data.active).toHaveLength(0);
    expect(data.counts.completed).toBe(2);
    expect(data.counts.total).toBe(2);
    expect(data.recent[0].tokens.totalTokens).toBe(150);
  });

  it("marca sessões ativas e respeita o estado ao vivo", () => {
    const active: ActiveSessionInfo[] = [
      {
        id: "ses_live",
        providerID: "openrouter",
        modelID: "code-model",
        modelName: "code-model",
        providerName: "OpenRouter",
        startedAt: "2026-12-15T11:00:00.000Z",
        tokens: { ...EMPTY, totalTokens: 10, requests: 1 },
      },
    ];
    const running = service(active, "running").getWorkspace();
    expect(running.active[0].state).toBe("working");
    expect(running.counts.active).toBe(1);

    const waiting = service(active, "idle").getWorkspace();
    expect(waiting.active[0].state).toBe("waiting");
  });

  it("não inventa papéis a partir do histórico e usa a identidade desconhecida", () => {
    seedHistory();
    const data = service([]).getWorkspace();
    for (const node of data.recent) {
      expect(node.role).toBe("Agente não identificado");
      expect(node.roleSlug).toBe("unknown");
      expect(node.entity).toBe("session");
      expect(node.roleEvidence).toBeTruthy();
    }
  });

  it("reconcilia sessão ativa e histórico pela mesma chave, sem duplicar cartões", () => {
    seedHistory();
    const active: ActiveSessionInfo[] = [
      {
        id: "ses_frontend",
        providerID: "openrouter",
        modelID: "code-model",
        modelName: "code-model",
        providerName: "OpenRouter",
        startedAt: "2026-12-15T12:00:00.000Z",
        tokens: { ...EMPTY, totalTokens: 250, requests: 2 },
      },
    ];
    const data = service(active).getWorkspace();
    expect(data.active).toHaveLength(1);
    expect(data.recent.map((node) => node.sessionID)).not.toContain("ses_frontend");
    expect(data.counts.total).toBe(2);
    expect(new Set([...data.active, ...data.recent].map((node) => node.id)).size).toBe(data.counts.total);
  });

  it("só declara agente com agentID real e subagente com parentID real", () => {
    const active: ActiveSessionInfo[] = [
      {
        id: "ses_agent",
        providerID: "openrouter",
        modelID: "code-model",
        modelName: "code-model",
        providerName: "OpenRouter",
        agentID: "frontend-specialist",
        startedAt: "2026-12-15T11:00:00.000Z",
        tokens: { ...EMPTY, totalTokens: 10, requests: 1 },
      },
      {
        id: "ses_sub",
        providerID: "openrouter",
        modelID: "code-model",
        modelName: "code-model",
        providerName: "OpenRouter",
        parentID: "ses_agent",
        startedAt: "2026-12-15T11:01:00.000Z",
        tokens: { ...EMPTY, totalTokens: 5, requests: 1 },
      },
      {
        id: "ses_plain",
        providerID: "openrouter",
        modelID: "code-model",
        modelName: "code-model",
        providerName: "OpenRouter",
        startedAt: "2026-12-15T11:02:00.000Z",
        tokens: { ...EMPTY, totalTokens: 1, requests: 1 },
      },
    ];
    const data = service(active).getWorkspace();
    const agent = data.active.find((node) => node.sessionID === "ses_agent");
    const subagent = data.active.find((node) => node.sessionID === "ses_sub");
    const plain = data.active.find((node) => node.sessionID === "ses_plain");
    expect(agent).toMatchObject({ entity: "agent", role: "frontend-specialist", roleSlug: "frontend-specialist" });
    expect(subagent).toMatchObject({ entity: "subagent", role: "Agente não identificado", roleSlug: "unknown" });
    expect(subagent?.parentSessionID).toBe("ses_agent");
    expect(subagent?.roleEvidence).toContain("parentID");
    expect(plain).toMatchObject({ entity: "session", role: "Agente não identificado", roleSlug: "unknown" });
  });

  it("não conta a mesma sessão como ociosa e concluída ao mesmo tempo", () => {
    seedHistory();
    const active: ActiveSessionInfo[] = [
      {
        id: "ses_waiting",
        providerID: "openrouter",
        modelID: "code-model",
        modelName: "code-model",
        providerName: "OpenRouter",
        startedAt: "2026-12-15T11:00:00.000Z",
        tokens: { ...EMPTY, totalTokens: 10, requests: 1 },
      },
    ];
    const data = service(active, "idle").getWorkspace();
    expect(data.counts.idle).toBe(1);
    expect(data.counts.completed).toBe(2);
    const sum =
      data.counts.active + data.counts.idle + data.counts.completed + data.counts.failed + data.counts.interrupted;
    expect(sum).toBe(data.counts.total);
  });

  it("marca falhas registradas na atividade", () => {
    seedHistory();
    db.insertActivity({
      id: "act_err",
      at: "2026-12-15T10:02:00.000Z",
      kind: "error",
      severity: "error",
      title: "Falha",
      sessionID: "ses_tests",
      source: "opencode.event",
    });
    const data = service([]).getWorkspace();
    const tests = data.recent.find((node) => node.sessionID === "ses_tests");
    expect(tests?.state).toBe("failed");
    expect(data.counts.failed).toBe(1);
  });

  it("declara integrações sem inventar telemetria", () => {
    const data = service([]).getWorkspace();
    const external = data.integrations.find((item) => item.id === "compatible-clients");
    expect(external?.available).toBe(false);
    expect(external?.telemetry).toBe("none");
    const opencode = data.integrations.find((item) => item.id === "opencode");
    expect(opencode?.telemetry).toBe("full");
  });
});

describe("configurações de mascotes", () => {
  it("normaliza valores inválidos e preserva favoritos", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "occ-mascot-"));
    const db = new AppDatabase(path.join(dir, "m.db"));
    try {
      const settings = new SettingsService(db);
      const next = settings.update({
        mascots: {
          primary: "dragon" as never,
          size: "huge" as never,
          opacity: 999,
          favorites: ["robot", "nope" as never, "cat"],
          roleAssignments: { frontend: "fox", "../evil": "cat" },
          position: { x: -50, y: 99999 },
        },
      });
      expect(next.mascots.primary).toBe("robot");
      expect(next.mascots.size).toBe("md");
      expect(next.mascots.opacity).toBe(100);
      expect(next.mascots.favorites).toEqual(["robot", "cat"]);
      expect(next.mascots.roleAssignments).toEqual({ frontend: "fox" });
      expect(next.mascots.position.x).toBe(0);
      expect(next.mascots.position.y).toBe(4000);
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("normaliza a preferência de notificação de credenciais", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "occ-credset-"));
    const db = new AppDatabase(path.join(dir, "c.db"));
    try {
      const settings = new SettingsService(db);
      const next = settings.update({ credentials: { scanIntervalMs: 1, notifyOnNew: false } });
      expect(next.credentials.scanIntervalMs).toBe(30_000);
      expect(next.credentials.notifyOnNew).toBe(false);
      expect(next.credentials.notifyDismissed).toBe(false);
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});