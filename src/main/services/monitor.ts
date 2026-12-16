import crypto from "node:crypto";
import type { ActiveSessionInfo, ActivityEvent, AppEvent, LiveUsage, QuotaLimit, SyncStatus, UsageTotals } from "../../shared/types";
import { EMPTY_USAGE } from "../../shared/quota";
import type { AppDatabase } from "../lib/database";
import type { Logger } from "../lib/logger";
import { safeErrorMessage } from "../lib/errors";
import type { SettingsService } from "./settings";
import type { CredentialVault } from "./vault";
import type { OpenCodeDiscovery, DiscoveredServer } from "./discovery";
import { OpenCodeClient, OpenCodeEventStream } from "./opencode-client";
import type { CatalogService } from "./catalog";
import type { OpenCodeImporter } from "./opencode-importer";
import type { QuotaService } from "./quota-service";
import type { AlertService } from "./alerts";
import type { UsageService } from "./usage-service";

export interface MonitorDeps {
  db: AppDatabase;
  settings: SettingsService;
  vault: CredentialVault;
  discovery: OpenCodeDiscovery;
  catalog: CatalogService;
  importer: OpenCodeImporter;
  quota: QuotaService;
  alerts: AlertService;
  usage: UsageService;
  logger: Logger;
  broadcast: (event: Omit<AppEvent, "revision" | "at"> & { revision?: number; at?: string }) => void;
  broadcastLive: (live: LiveUsage) => void;
  recordActivitySafe: (event: ActivityEvent) => void;
}

interface LiveState {
  sessionID: string;
  providerID: string;
  modelID: string;
  tokens: UsageTotals;
  updatedAt: string;
  state: "running" | "idle";
  startedAt: string;
}

export class MonitorService {
  private client: OpenCodeClient | null = null;
  private server: DiscoveredServer | null = null;
  private stream: OpenCodeEventStream;
  private activeSessions = new Map<string, ActiveSessionInfo>();
  private liveBySession = new Map<string, LiveState>();
  private timer: NodeJS.Timeout | null = null;
  private readonly startedAt = new Date().toISOString();
  private lastDiscoveryAttempt = 0;
  private lastImportAttempt = 0;
  private lastCatalogRefresh = 0;
  private importInFlight = false;
  private importAgain = false;
  private eventImportTimer: NodeJS.Timeout | null = null;
  private activeRefreshAt = 0;
  private lastActiveError: string | null = null;
  private lastImportError: string | null = null;
  private paused = false;
  private running = false;
  private syncPromise: Promise<void> | null = null;
  private lastSyncFinishedAt: string | null = null;

  constructor(private readonly deps: MonitorDeps) {
    this.stream = new OpenCodeEventStream(
      {
        onConnected: () => this.onStreamConnected(),
        onEvent: (type, data, created, id) => this.onOpenCodeEvent(type, data, created, id),
        onDisconnected: (reason, willRetry) => this.onStreamDisconnected(reason, willRetry),
        onReconnect: () => this.onStreamReconnect(),
        onHeartbeat: () => this.deps.discovery.markEventAt(),
      },
      deps.logger,
    );
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const settings = this.deps.settings.get();
    this.paused = !settings.startup.startMonitoring;
    this.deps.quota.setPaused(this.paused);
    if (!this.paused) this.deps.quota.start();
    this.deps.logger.info("Monitor iniciado", { paused: this.paused });
    await this.ensureConnected(true);
    if (!this.paused) {
      this.startStream();
      void this.runInitialSync();
    }
    this.timer = setInterval(() => void this.loop(), 5_000);
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.eventImportTimer) {
      clearTimeout(this.eventImportTimer);
      this.eventImportTimer = null;
    }
    this.stream.stop();
    this.deps.quota.stop();
  }

  getClient(): OpenCodeClient | null {
    return this.client;
  }

  getServer(): DiscoveredServer | null {
    return this.server;
  }

  isPaused(): boolean {
    return this.paused;
  }

  isRunning(): boolean {
    return this.running;
  }

  getActiveSessions(): ActiveSessionInfo[] {
    return [...this.activeSessions.values()].map((session) => structuredClone(session));
  }

  getSessionLiveState(sessionID: string): "running" | "idle" | null {
    return this.liveBySession.get(sessionID)?.state ?? null;
  }

  getLiveUsage(): LiveUsage | null {
    const live = [...this.liveBySession.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
    if (!live) return null;
    return this.toLiveUsage(live);
  }

  getSyncStatus(): SyncStatus {
    return {
      running: this.running && !this.paused,
      lastSyncAt: this.deps.quota.getLastSyncAt(),
      lastFullSyncAt: this.deps.importer.getLastFullAt(),
      nextSyncAt: this.deps.quota.getNextSyncAt(),
      lastError: this.lastImportError ?? this.lastActiveError ?? this.deps.discovery.getStatus().lastError,
      progress: this.deps.quota.getProgress(),
      phase: this.paused ? "Monitoramento pausado" : this.deps.quota.getPhase(),
    };
  }

  async setPaused(paused: boolean): Promise<void> {
    if (this.paused === paused) return;
    this.paused = paused;
    this.deps.quota.setPaused(paused);
    if (paused) {
      this.stream.stop();
      this.deps.discovery.setEventStream("disabled");
      this.deps.recordActivitySafe({
        id: `act_${crypto.randomUUID()}`,
        at: new Date().toISOString(),
        kind: "sync",
        severity: "info",
        title: "Monitoramento pausado",
        detail: "Consultas de cota, importação e eventos do OpenCode foram pausados pelo usuário.",
        source: "system",
      });
    } else {
      this.deps.quota.start();
      await this.ensureConnected(false);
      this.startStream();
      await this.syncNow();
      this.deps.recordActivitySafe({
        id: `act_${crypto.randomUUID()}`,
        at: new Date().toISOString(),
        kind: "sync",
        severity: "success",
        title: "Monitoramento retomado",
        detail: "Coleta de eventos e consultas de cota reativadas.",
        source: "system",
      });
    }
    this.broadcast("monitor-pause");
  }

  async rediscover(): Promise<void> {
    this.stream.stop();
    this.client = null;
    this.server = null;
    this.deps.discovery.markDisconnected("Redescoberta solicitada pelo usuário.");
    this.broadcast("connection");
    await this.ensureConnected(true);
    if (!this.paused) {
      this.startStream();
      await this.syncNow();
    }
  }

  async syncNow(): Promise<void> {
    if (this.syncPromise) return this.syncPromise;
    this.syncPromise = this.doSyncNow().finally(() => {
      this.syncPromise = null;
      this.lastSyncFinishedAt = new Date().toISOString();
      this.broadcast("sync");
    });
    return this.syncPromise;
  }

  private async doSyncNow(): Promise<void> {
    if (this.paused) return;
    await this.ensureConnected(false);
    const settings = this.deps.settings.get();
    if (this.client && Date.now() - this.lastCatalogRefresh > Math.max(settings.opencode.pollIntervalMs, 60_000)) {
      await this.deps.catalog.refresh(this.client);
      this.lastCatalogRefresh = Date.now();
    }
    await this.runImporter(!this.deps.importer.getLastCursorAt());
    await this.refreshActiveSessions(true);
    const ids = this.deps.usage.listProviderIDs();
    await this.deps.quota.refreshProviders(ids, true);
    this.evaluateAlerts();
    this.broadcast("sync-complete");
  }

  private async runInitialSync(): Promise<void> {
    await this.deps.catalog.refresh(this.client!);
    this.lastCatalogRefresh = Date.now();
    await this.runImporter(!this.deps.importer.getLastCursorAt());
    await this.refreshActiveSessions(true);
    this.evaluateAlerts();
    const ids = this.deps.usage.listProviderIDs();
    await this.deps.quota.refreshProviders(ids, false);
    this.evaluateAlerts();
    this.broadcast("startup-sync");
  }

  private startStream(): void {
    if (this.paused) return;
    const settings = this.deps.settings.get();
    if (!settings.opencode.captureEvents) {
      this.deps.discovery.setEventStream("disabled");
      return;
    }
    if (this.server) {
      this.deps.discovery.setEventStream("reconnecting");
      this.stream.start(this.server);
    }
  }

  private async ensureConnected(force: boolean): Promise<boolean> {
    if (this.client && this.deps.discovery.getStatus().state === "connected") return true;
    if (!force && Date.now() - this.lastDiscoveryAttempt < 12_000) {
      return Boolean(this.client);
    }
    this.lastDiscoveryAttempt = Date.now();
    try {
      const server = await this.deps.discovery.discover(this.deps.settings.get(), force);
      if (!server) {
        this.client = null;
        this.server = null;
        this.broadcast("connection");
        return false;
      }
      const isNew = !this.server || this.server.url !== server.url || this.server.password !== server.password;
      this.server = server;
      this.client = new OpenCodeClient(server);
      if (isNew) {
        this.deps.recordActivitySafe({
          id: `act_${crypto.randomUUID()}`,
          at: new Date().toISOString(),
          kind: "connection",
          severity: "success",
          title: "OpenCode local conectado",
          detail: `API v${server.version} em ${server.url}.`,
          source: "system",
        });
      }
      this.broadcast("connection");
      return true;
    } catch (error) {
      this.lastActiveError = safeErrorMessage(error);
      this.client = null;
      this.broadcast("connection");
      return false;
    }
  }

  private async loop(): Promise<void> {
    if (!this.running || this.paused) return;
    try {
      const status = this.deps.discovery.getStatus();
      if (!this.client || status.state !== "connected") {
        const connected = await this.ensureConnected(false);
        if (connected) {
          this.startStream();
          void this.onStreamReconnect();
        }
        this.broadcast("connection-poll");
        if (!connected) return;
      }
      const settings = this.deps.settings.get();
      if (Date.now() - this.lastCatalogRefresh > 10 * 60_000) {
        const refresh = await this.deps.catalog.refresh(this.client!).catch(() => null);
        if (refresh) this.lastCatalogRefresh = Date.now();
      }
      await this.refreshActiveSessions(false);
      if (Date.now() - this.lastImportAttempt >= settings.sync.usageRescanMs) {
        await this.runImporter(false);
      }
      const ids = this.deps.usage.listProviderIDs();
      await this.deps.quota.tick(ids, 2);
      this.evaluateAlerts();
    } catch (error) {
      this.lastActiveError = safeErrorMessage(error);
      this.deps.logger.warn("Ciclo de monitoramento falhou", { error: this.lastActiveError });
    }
  }

  private async runImporter(full: boolean): Promise<void> {
    if (this.importInFlight) {
      this.importAgain = true;
      return;
    }
    this.importInFlight = true;
    this.lastImportAttempt = Date.now();
    try {
      const settings = this.deps.settings.get();
      const result = await this.deps.importer.importOnce({
        full,
        storeSessionIDs: settings.privacy.storeSessionIDs,
        retentionDays: settings.privacy.retentionDays,
      });
      this.lastImportError = result.ok ? null : result.message;
      if (result.ok && (result.inserted > 0 || result.updated > 0)) {
        this.broadcast("usage-import");
      }
    } finally {
      this.importInFlight = false;
      if (this.importAgain) {
        this.importAgain = false;
        setTimeout(() => void this.runImporter(false), 1_000);
      }
    }
  }

  private scheduleEventImport(): void {
    if (this.eventImportTimer || this.paused) return;
    this.eventImportTimer = setTimeout(() => {
      this.eventImportTimer = null;
      void this.runImporter(false);
    }, 1_500);
  }

  private async refreshActiveSessions(force: boolean): Promise<void> {
    if (!this.client || this.paused) return;
    const settings = this.deps.settings.get();
    if (!force && Date.now() - this.activeRefreshAt < Math.max(5_000, settings.opencode.pollIntervalMs)) return;
    this.activeRefreshAt = Date.now();
    try {
      const active = await this.client.getActiveSessions();
      const next = new Map<string, ActiveSessionInfo>();
      for (const [sessionID, value] of Object.entries(active)) {
        if (!value || typeof value !== "object") continue;
        const live = this.liveBySession.get(sessionID);
        const latest = this.deps.db.getLatestSessionModel(sessionID);
        const providerID = live?.providerID ?? latest?.provider_id ?? "desconhecido";
        const modelID = live?.modelID ?? latest?.model_id ?? "desconhecido";
        const providerName = this.deps.catalog.getProviderName(providerID);
        const modelName = this.deps.catalog.getModelName(providerID, modelID);
        const tokens = live?.tokens ?? this.sessionTokensFromDb(sessionID);
        const title = typeof value.title === "string" && value.title.trim() ? value.title.trim() : undefined;
        const parentID = firstString(value.parentID, value.parent_id, value.parentSessionID);
        const agentID = firstString(value.agentID, value.agentId, value.agent);
        next.set(sessionID, {
          id: sessionID,
          providerID,
          modelID,
          modelName,
          providerName,
          title,
          parentID,
          agentID,
          startedAt: live?.startedAt ?? this.startedAt,
          tokens,
        });
        if (live) live.state = value.type === "running" ? "running" : "idle";
      }
      this.activeSessions = next;
      this.lastActiveError = null;
    } catch (error) {
      this.lastActiveError = safeErrorMessage(error);
    }
  }

  private sessionTokensFromDb(sessionID: string): UsageTotals {
    const rows = this.deps.db.getUsageRows("1970-01-01T00:00:00.000Z", new Date().toISOString(), undefined, undefined, sessionID);
    const totals: UsageTotals = { ...EMPTY_USAGE };
    for (const row of rows) {
      totals.requests += 1;
      totals.inputTokens += row.input_tokens;
      totals.outputTokens += row.output_tokens;
      totals.reasoningTokens += row.reasoning_tokens;
      totals.cacheReadTokens += row.cache_read_tokens;
      totals.cacheWriteTokens += row.cache_write_tokens;
      totals.totalTokens += row.total_tokens;
      totals.costUsd += row.cost_usd;
      if (!totals.lastUsedAt || row.created_at > totals.lastUsedAt) totals.lastUsedAt = row.created_at;
    }
    return totals;
  }

  private onStreamConnected(): void {
    this.deps.discovery.setEventStream("connected");
    this.deps.discovery.markEventAt();
    this.deps.alerts.providerReconnected("OpenCode Desktop", "opencode", "O canal de eventos em tempo real voltou a responder.");
    this.broadcast("connection");
  }

  private onStreamDisconnected(reason: string, willRetry: boolean): void {
    this.deps.discovery.setEventStream(willRetry ? "reconnecting" : "disconnected", {
      attempt: this.stream.getAttempt(),
      error: reason,
    });
    this.deps.logger.warn("Stream de eventos desconectado", { reason, willRetry });
    if (this.stream.getAttempt() >= 2) {
      const status = this.deps.discovery.getStatus();
      this.deps.alerts.providerDisconnected("OpenCode Desktop", "opencode", `O stream de eventos local caiu: ${reason}`);
      this.lastActiveError = reason;
      if (status.state === "connected") this.deps.discovery.markError(reason);
    }
    this.broadcast("connection");
  }

  private onStreamReconnect(): void {
    this.deps.discovery.setEventStream("connected");
    this.deps.discovery.markEventAt();
    this.deps.alerts.providerReconnected("OpenCode Desktop", "opencode", "O canal de eventos em tempo real voltou a responder.");
    this.scheduleEventImport();
    void this.refreshActiveSessions(true);
    this.broadcast("connection");
  }

  private onOpenCodeEvent(type: string, data: Record<string, unknown>, created: number, eventID: string | null): void {
    const at = new Date(created || Date.now()).toISOString();
    this.deps.discovery.markEventAt();
    if (type === "server.connected") return;
    const sessionID = typeof data.sessionID === "string" ? data.sessionID : undefined;
    const model = asRecord(data.model);
    const providerID = typeof model.providerID === "string" ? model.providerID : undefined;
    const modelID = typeof model.id === "string" ? model.id : undefined;
    const tokens = parseTokens(data.tokens);
    const activityID = `act_${eventID ?? crypto.randomUUID()}`;

    if (sessionID && (type === "session.model.selected" || type === "session.step.started")) {
      const existing = this.liveBySession.get(sessionID);
      const latest = this.deps.db.getLatestSessionModel(sessionID);
      const nextProvider = providerID ?? existing?.providerID ?? latest?.provider_id;
      const nextModel = modelID ?? existing?.modelID ?? latest?.model_id;
      if (nextProvider && nextModel) {
        const live: LiveState = existing ?? {
          sessionID,
          providerID: nextProvider,
          modelID: nextModel,
          tokens: this.sessionTokensFromDb(sessionID),
          updatedAt: at,
          state: "running",
          startedAt: at,
        };
        live.providerID = nextProvider;
        live.modelID = nextModel;
        live.state = "running";
        live.updatedAt = at;
        this.liveBySession.set(sessionID, live);
      }
    }

    if (sessionID && type === "session.usage.updated" && tokens) {
      const existing = this.liveBySession.get(sessionID);
      const latest = this.deps.db.getLatestSessionModel(sessionID);
      const provider = existing?.providerID ?? latest?.provider_id;
      const model = existing?.modelID ?? latest?.model_id;
      if (provider && model) {
        const live: LiveState = existing ?? {
          sessionID,
          providerID: provider,
          modelID: model,
          tokens: { ...EMPTY_USAGE },
          updatedAt: at,
          state: "running",
          startedAt: at,
        };
        const previousUsage = this.activeSessions.get(sessionID)?.tokens;
        live.tokens = {
          ...(tokens ?? live.tokens),
          requests: Math.max(live.tokens.requests, previousUsage?.requests ?? 0, 1),
        };
        live.tokens.costUsd = typeof data.cost === "number" ? data.cost : live.tokens.costUsd;
        live.updatedAt = at;
        this.liveBySession.set(sessionID, live);
        this.activeSessions.set(sessionID, {
          id: sessionID,
          providerID: live.providerID,
          modelID: live.modelID,
          providerName: this.deps.catalog.getProviderName(live.providerID),
          modelName: this.deps.catalog.getModelName(live.providerID, live.modelID),
          startedAt: live.startedAt,
          tokens: live.tokens,
        });
        this.deps.broadcastLive(this.toLiveUsage(live));
        this.scheduleEventImport();
      }
    }

    if (sessionID && type === "session.step.ended" && tokens) {
      const live = this.liveBySession.get(sessionID) ?? this.activeSessions.get(sessionID);
      if (live) {
        const providerIDForActivity = "providerID" in live ? live.providerID : undefined;
        const modelIDForActivity = "modelID" in live ? live.modelID : undefined;
        this.deps.recordActivitySafe({
          id: activityID,
          at,
          kind: "usage",
          severity: "info",
          title: `${this.deps.catalog.getProviderName(providerIDForActivity ?? "desconhecido")}: resposta concluída`,
          detail: tokenDetail(tokens, typeof data.cost === "number" ? data.cost : undefined),
          providerID: providerIDForActivity,
          modelID: modelIDForActivity,
          sessionID,
          source: "opencode.event",
          metadata: {
            inputTokens: tokens.inputTokens,
            outputTokens: tokens.outputTokens,
            reasoningTokens: tokens.reasoningTokens,
            totalTokens: tokens.totalTokens,
          },
        });
      }
      this.scheduleEventImport();
    }

    if (type === "session.model.selected" && providerID && modelID) {
      this.deps.recordActivitySafe({
        id: activityID,
        at,
        kind: "model.selected",
        severity: "info",
        title: `Modelo selecionado: ${this.deps.catalog.getModelName(providerID, modelID)}`,
        detail: `${this.deps.catalog.getProviderName(providerID)}${sessionID ? ` · sessão ${shortSession(sessionID)}` : ""}`,
        providerID,
        modelID,
        sessionID,
        source: "opencode.event",
      });
      this.broadcast("model-selected");
    }

    if (type === "session.error" || type === "session.execution.failed") {
      const message = sanitizeEventMessage(data);
      this.deps.recordActivitySafe({
        id: activityID,
        at,
        kind: "error",
        severity: "error",
        title: "Falha em execução do OpenCode",
        detail: message || "O OpenCode reportou uma falha sem detalhes públicos.",
        providerID,
        modelID,
        sessionID,
        source: "opencode.event",
      });
      this.broadcast("session-error");
    }

    if (type === "session.created" || type === "session.deleted") {
      this.scheduleEventImport();
    }

    if (type === "provider.updated" && this.client) {
      void this.deps.catalog.refresh(this.client).then(() => {
        this.lastCatalogRefresh = Date.now();
        this.broadcast("catalog");
      });
    }
  }

  private toLiveUsage(live: LiveState): LiveUsage {
    return {
      sessionID: live.sessionID,
      providerID: live.providerID,
      modelID: live.modelID,
      modelName: this.deps.catalog.getModelName(live.providerID, live.modelID),
      providerName: this.deps.catalog.getProviderName(live.providerID),
      tokens: live.tokens,
      updatedAt: live.updatedAt,
      state: live.state,
    };
  }

  private evaluateAlerts(): void {
    if (this.paused) return;
    const limits = this.deps.usage.listQuotas();
    this.deps.alerts.evaluate(limits);
  }

  private broadcast(reason: string): void {
    this.deps.broadcast({ type: "data-changed", reason });
  }
}

function parseTokens(value: unknown): UsageTotals | null {
  const record = asRecord(value);
  if (Object.keys(record).length === 0) return null;
  const input = safeInteger(record.input);
  const output = safeInteger(record.output);
  const reasoning = safeInteger(record.reasoning);
  const cache = asRecord(record.cache);
  const cacheRead = safeInteger(cache.read);
  const cacheWrite = safeInteger(cache.write);
  return {
    requests: 1,
    inputTokens: input,
    outputTokens: output,
    reasoningTokens: reasoning,
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
    totalTokens: input + output + reasoning,
    costUsd: 0,
    lastUsedAt: new Date().toISOString(),
  };
}

function safeInteger(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.round(number);
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const nested = (value as Record<string, unknown>).id;
      if (typeof nested === "string" && nested.trim()) return nested.trim();
    }
  }
  return undefined;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function tokenDetail(tokens: UsageTotals, cost: number | undefined): string {
  const parts = [
    `${tokens.inputTokens.toLocaleString("pt-BR")} entrada`,
    `${tokens.outputTokens.toLocaleString("pt-BR")} saída`,
  ];
  if (tokens.reasoningTokens) parts.push(`${tokens.reasoningTokens.toLocaleString("pt-BR")} raciocínio`);
  if (cost && cost > 0) parts.push(`US$ ${cost.toFixed(4)}`);
  return parts.join(" · ");
}

function sanitizeEventMessage(data: Record<string, unknown>): string {
  const raw = data.error ?? data.message;
  if (typeof raw === "string") return raw.slice(0, 300);
  if (raw && typeof raw === "object") {
    const message = (raw as Record<string, unknown>).message;
    if (typeof message === "string") return message.slice(0, 300);
  }
  return "";
}

function shortSession(sessionID: string): string {
  return sessionID.length > 12 ? `${sessionID.slice(0, 8)}…` : sessionID;
}

export function mergeQuotaLimits(limits: QuotaLimit[]): QuotaLimit[] {
  const map = new Map<string, QuotaLimit>();
  for (const limit of limits) map.set(limit.key, limit);
  return [...map.values()];
}
