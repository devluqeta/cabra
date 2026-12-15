import crypto from "node:crypto";
import type { AccountFact, ActivityEvent, AlertSettings, AppSettings, ProviderError, QuotaLimit, Reliability } from "../../shared/types";
import type { AppDatabase } from "../lib/database";
import type { Logger } from "../lib/logger";
import { ProviderFetchError, safeErrorMessage } from "../lib/errors";
import { isAbortError } from "../lib/errors";
import type { SettingsService } from "./settings";
import type { CredentialVault } from "./vault";
import type { CatalogService } from "./catalog";
import type { OpenCodeClient } from "./opencode-client";
import type { AdapterContext } from "./adapters/types";
import { MissingCredentialError } from "./adapters/types";
import type { AdapterRegistry } from "./adapters/registry";

export interface ProviderQuotaState {
  providerID: string;
  limits: QuotaLimit[];
  accountFacts: AccountFact[];
  freeModelIDs: string[];
  reliability: Reliability;
  notes: string[];
  observedAt: string | null;
  lastAttemptAt: string | null;
  lastError: ProviderError | null;
  nextRefreshAt: string | null;
  credentialMissing: boolean;
  credentialValid: boolean | null;
  accountLabel?: string;
  isFreeTier?: boolean;
  stale: boolean;
  failureCount: number;
}

export interface QuotaServiceDeps {
  db: AppDatabase;
  settings: SettingsService;
  vault: CredentialVault;
  catalog: CatalogService;
  registry: AdapterRegistry;
  logger: Logger;
  getClient: () => OpenCodeClient | null;
  recordActivity: (event: ActivityEvent) => void;
  onChanged: (reason: string) => void;
}

export class QuotaService {
  private states = new Map<string, ProviderQuotaState>();
  private readonly inFlight = new Map<string, Promise<ProviderQuotaState>>();
  private readonly controllers = new Set<AbortController>();
  private running = false;
  private paused = false;
  private lastSyncAt: string | null = null;
  private nextSyncAt: string | null = null;
  private phase = "Aguardando conexão";
  private progress = 0;

  constructor(private readonly deps: QuotaServiceDeps) {
    for (const snapshot of deps.db.loadQuotaSnapshots()) {
      this.states.set(snapshot.providerID, {
        providerID: snapshot.providerID,
        limits: snapshot.limits,
        accountFacts: snapshot.accountFacts,
        freeModelIDs: snapshot.freeModelIDs,
        reliability: snapshot.reliability,
        notes: snapshot.notes,
        observedAt: snapshot.observedAt,
        lastAttemptAt: null,
        lastError: null,
        nextRefreshAt: new Date().toISOString(),
        credentialMissing: false,
        credentialValid: null,
        stale: true,
        failureCount: 0,
      });
      this.lastSyncAt = latest(this.lastSyncAt, snapshot.observedAt);
    }
    this.recomputeNextSyncAt();
  }

  start(): void {
    this.running = true;
    this.phase = "Monitorando cotas";
  }

  stop(): void {
    this.running = false;
    for (const controller of this.controllers) controller.abort();
    this.controllers.clear();
    this.inFlight.clear();
    this.phase = "Monitoramento parado";
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.phase = paused ? "Monitoramento pausado" : "Monitorando cotas";
    if (paused) {
      for (const controller of this.controllers) controller.abort();
      this.controllers.clear();
    } else {
      this.running = true;
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  getState(providerID: string): ProviderQuotaState | null {
    const state = this.states.get(providerID);
    return state ? structuredClone(state) : null;
  }

  getAllStates(): ProviderQuotaState[] {
    return [...this.states.values()].map((state) => structuredClone(state));
  }

  getLastSyncAt(): string | null {
    return this.lastSyncAt;
  }

  getNextSyncAt(): string | null {
    return this.nextSyncAt;
  }

  getPhase(): string {
    return this.phase;
  }

  getProgress(): number {
    return this.progress;
  }

  isRunning(): boolean {
    return this.running && !this.paused;
  }

  isBusy(): boolean {
    return this.inFlight.size > 0;
  }

  seedProvider(providerID: string): void {
    if (this.states.has(providerID)) return;
    const settings = this.deps.settings.get();
    const adapter = this.deps.registry.resolve(providerID, settings);
    this.states.set(providerID, {
      providerID,
      limits: [],
      accountFacts: [],
      freeModelIDs: [],
      reliability: "unavailable",
      notes: adapter.id === "unsupported" ? ["Uso observado; nenhum adaptador de cota disponível."] : [],
      observedAt: null,
      lastAttemptAt: null,
      lastError: null,
      nextRefreshAt: new Date().toISOString(),
      credentialMissing: false,
      credentialValid: null,
      stale: true,
      failureCount: 0,
    });
  }

  async tick(providerIDs: string[], maxConcurrent = 2): Promise<void> {
    if (!this.running || this.paused) return;
    const settings = this.deps.settings.get();
    const now = Date.now();
    this.phase = "Verificando cotas";
    const due = providerIDs
      .filter((providerID) => !settings.monitoringDisabled.includes(providerID))
      .map((providerID) => {
        this.seedProvider(providerID);
        return this.states.get(providerID)!;
      })
      .filter((state) => !state.nextRefreshAt || Date.parse(state.nextRefreshAt) <= now)
      .filter((state) => !this.inFlight.has(state.providerID))
      .sort((a, b) => (a.nextRefreshAt ?? "").localeCompare(b.nextRefreshAt ?? ""));

    if (!due.length) {
      this.recomputeNextSyncAt();
      return;
    }
    const batch = due.slice(0, Math.max(1, maxConcurrent));
    await Promise.allSettled(batch.map((state) => this.refreshProvider(state.providerID, false)));
    this.recomputeNextSyncAt();
    this.phase = this.inFlight.size ? "Consultando provedores" : "Monitorando cotas";
  }

  async refreshProviders(providerIDs: string[], force = true): Promise<void> {
    if (this.paused && !force) return;
    const settings = this.deps.settings.get();
    const list = providerIDs.filter((id) => !settings.monitoringDisabled.includes(id));
    for (const providerID of list) this.seedProvider(providerID);
    // Simple concurrency gate of two.
    let index = 0;
    const workers = Array.from({ length: Math.min(2, list.length) }, async () => {
      for (;;) {
        const current = index++;
        if (current >= list.length) return;
        await this.refreshProvider(list[current], force).catch(() => undefined);
      }
    });
    await Promise.all(workers);
    this.recomputeNextSyncAt();
  }

  async refreshProvider(providerID: string, force = false): Promise<ProviderQuotaState> {
    const existing = this.inFlight.get(providerID);
    if (existing) return existing;
    const settings = this.deps.settings.get();
    this.seedProvider(providerID);
    const state = this.states.get(providerID)!;
    if (!force && state.nextRefreshAt && Date.parse(state.nextRefreshAt) > Date.now()) return structuredClone(state);
    if (settings.monitoringDisabled.includes(providerID)) {
      state.nextRefreshAt = new Date(Date.now() + 300_000).toISOString();
      return structuredClone(state);
    }
    const promise = this.doRefresh(providerID, settings, state).finally(() => {
      this.inFlight.delete(providerID);
      this.recomputeNextSyncAt();
      this.progress = 0;
    });
    this.inFlight.set(providerID, promise);
    return promise;
  }

  private async doRefresh(providerID: string, settings: AppSettings, state: ProviderQuotaState): Promise<ProviderQuotaState> {
    const adapter = this.deps.registry.resolve(providerID, settings);
    const startedAt = Date.now();
    state.lastAttemptAt = new Date().toISOString();
    state.nextRefreshAt = new Date(Date.now() + this.deps.registry.refreshMs(providerID, settings)).toISOString();
    this.progress = 10;
    if (adapter.id === "unsupported") {
      state.notes = ["Uso observado; nenhum adaptador de cota disponível. Configure um adaptador genérico para consultar um endpoint real."];
      state.reliability = "unavailable";
      state.stale = false;
      state.nextRefreshAt = new Date(Date.now() + 300_000).toISOString();
      this.deps.onChanged("quota-unsupported");
      return structuredClone(state);
    }
    const credential = this.deps.vault.get(providerID);
    if (adapter.requiresCredential && !credential) {
      state.credentialMissing = true;
      state.credentialValid = null;
      state.notes = credentialNotes(providerID);
      state.reliability = "unavailable";
      state.stale = Boolean(state.observedAt);
      state.lastError = null;
      state.nextRefreshAt = new Date(Date.now() + 300_000).toISOString();
      this.deps.onChanged("quota-credential-missing");
      return structuredClone(state);
    }
    state.credentialMissing = false;
    const controller = new AbortController();
    this.controllers.add(controller);
    this.progress = 30;
    const context: AdapterContext = {
      providerID,
      providerName: this.deps.catalog.getProviderName(providerID),
      credential,
      now: new Date(),
      settings,
      db: this.deps.db,
      logger: this.deps.logger,
      opencodeClient: this.deps.getClient(),
      signal: controller.signal,
      getCredential: (id) => this.deps.vault.get(id),
    };
    try {
      const outcome = await adapter.fetch(context);
      this.progress = 85;
      const previous = structuredClone(state);
      state.limits = sanitizeLimits(outcome.limits, providerID);
      state.accountFacts = outcome.accountFacts ?? [];
      state.freeModelIDs = outcome.freeModelIDs ?? [];
      state.reliability = outcome.limits.length ? outcome.reliability : "unavailable";
      state.notes = outcome.notes ?? [];
      state.observedAt = context.now.toISOString();
      state.lastError = null;
      state.credentialMissing = false;
      state.credentialValid = outcome.credentialValid ?? (credential ? true : null);
      state.accountLabel = outcome.accountLabel;
      state.isFreeTier = outcome.isFreeTier;
      state.stale = false;
      state.failureCount = 0;
      const interval = this.deps.registry.refreshMs(providerID, settings);
      const cache = Math.max(outcome.cacheMs ?? 0, interval);
      state.nextRefreshAt = new Date(Date.now() + cache).toISOString();
      this.lastSyncAt = context.now.toISOString();
      this.deps.db.saveQuotaSnapshot({
        providerID,
        limits: state.limits,
        accountFacts: state.accountFacts,
        freeModelIDs: state.freeModelIDs,
        reliability: state.reliability,
        notes: state.notes,
        observedAt: state.observedAt,
      });
      this.recordLimitChanges(providerID, previous, state, settings.alerts);
      this.deps.logger.info("Cota atualizada", {
        providerID,
        adapter: adapter.id,
        limits: state.limits.length,
        reliability: state.reliability,
        ms: Date.now() - startedAt,
      });
      this.deps.onChanged(`quota:${providerID}`);
      return structuredClone(state);
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) {
        state.nextRefreshAt = new Date(Date.now() + 15_000).toISOString();
        return structuredClone(state);
      }
      state.failureCount += 1;
      const message = safeErrorMessage(error);
      const status = error instanceof ProviderFetchError ? error.status : undefined;
      const retryAfterMs = error instanceof ProviderFetchError ? error.retryAfterMs : undefined;
      const providerError: ProviderError = {
        id: `perr_${crypto.randomUUID()}`,
        at: new Date().toISOString(),
        status,
        message,
        source: `${adapter.name} — consulta de cota`,
        retryAfter: retryAfterMs ? new Date(Date.now() + retryAfterMs).toISOString() : undefined,
      };
      if (error instanceof MissingCredentialError) {
        state.credentialMissing = true;
        state.notes = credentialNotes(providerID);
        state.reliability = "unavailable";
        state.lastError = null;
        state.stale = Boolean(state.observedAt);
        state.nextRefreshAt = new Date(Date.now() + 300_000).toISOString();
        return structuredClone(state);
      }
      state.lastError = providerError;
      state.stale = true;
      state.credentialValid = status === 401 || status === 403 ? false : state.credentialValid;
      this.recordProviderError(providerID, providerError);
      const base = this.deps.registry.refreshMs(providerID, settings);
      const backoff = Math.min(15 * 60_000, base * 2 ** Math.min(state.failureCount, 5));
      state.nextRefreshAt = new Date(Date.now() + Math.max(backoff, retryAfterMs ?? 0)).toISOString();
      this.deps.logger.warn("Falha ao consultar cota", { providerID, error: message, status });
      this.deps.onChanged(`quota-error:${providerID}`);
      return structuredClone(state);
    } finally {
      this.controllers.delete(controller);
    }
  }

  private recordProviderError(providerID: string, error: ProviderError): void {
    const recent = this.deps.db.listProviderErrors(providerID, 1);
    if (recent[0] && recent[0].message === error.message && Date.now() - Date.parse(recent[0].at) < 10 * 60_000) return;
    this.deps.db.insertProviderError({ ...error, providerID });
    const latestActivity = this.deps.db.listActivity({ providerID, kind: "error", limit: 1 });
    if (latestActivity[0] && latestActivity[0].title === `Falha ao consultar ${this.deps.catalog.getProviderName(providerID)}` && Date.now() - Date.parse(latestActivity[0].at) < 10 * 60_000) return;
    this.deps.recordActivity({
      id: `act_${crypto.randomUUID()}`,
      at: error.at,
      kind: "error",
      severity: "error",
      title: `Falha ao consultar ${this.deps.catalog.getProviderName(providerID)}`,
      detail: error.message,
      providerID,
      source: "provider.api",
    });
  }

  private recordLimitChanges(providerID: string, previous: ProviderQuotaState, next: ProviderQuotaState, alertSettings: AlertSettings): void {
    if (!previous.observedAt) return;
    const prev = new Map(previous.limits.map((limit) => [limit.key, limit]));
    for (const limit of next.limits) {
      const before = prev.get(limit.key);
      if (!before) continue;
      if (alertSettings.limitChange && before.total !== undefined && limit.total !== undefined && before.total !== limit.total) {
        this.deps.recordActivity({
          id: `act_${crypto.randomUUID()}`,
          at: new Date().toISOString(),
          kind: "limit.change",
          severity: "warning",
          title: `${this.deps.catalog.getProviderName(providerID)}: limite alterado`,
          detail: `${limit.label}: ${before.total} → ${limit.total}.`,
          providerID,
          source: "provider.api",
          metadata: { before: before.total, after: limit.total, limitKey: limit.key },
        });
      }
      const resetPassed = before.resetAt && Date.parse(before.resetAt) <= Date.now();
      const dropped = before.percentUsed !== undefined && limit.percentUsed !== undefined && before.percentUsed - limit.percentUsed > 10;
      if (alertSettings.quotaReset && resetPassed && dropped) {
        this.deps.recordActivity({
          id: `act_${crypto.randomUUID()}`,
          at: new Date().toISOString(),
          kind: "quota.reset",
          severity: "success",
          title: `${this.deps.catalog.getProviderName(providerID)}: cota renovada`,
          detail: `${limit.label}: ${before.percentUsed?.toFixed(0) ?? "?"}% → ${limit.percentUsed?.toFixed(0) ?? "?"}%.`,
          providerID,
          source: "provider.api",
        });
      }
    }
  }

  private recomputeNextSyncAt(): void {
    let min: string | null = null;
    for (const state of this.states.values()) {
      if (!state.nextRefreshAt) continue;
      min = min === null || Date.parse(state.nextRefreshAt) < Date.parse(min) ? state.nextRefreshAt : min;
    }
    this.nextSyncAt = min;
  }
}

function sanitizeLimits(limits: QuotaLimit[], providerID: string): QuotaLimit[] {
  const seen = new Set<string>();
  const out: QuotaLimit[] = [];
  for (const limit of limits) {
    if (!limit || typeof limit.key !== "string" || !limit.key) continue;
    if (limit.providerID !== providerID) continue;
    if (seen.has(limit.key)) continue;
    seen.add(limit.key);
    out.push(limit);
  }
  return out;
}

function credentialNotes(providerID: string): string[] {
  if (providerID === "openrouter") {
    return [
      "Credencial da OpenRouter não vinculada. Abra Configurações → Credenciais e vincule uma chave manualmente ou autorize o uso de uma credencial compatível do OpenCode.",
      "A cota oficial só é consultada depois que uma credencial estiver protegida no cofre do Windows.",
    ];
  }
  if (providerID === "tokenharbor") {
    return ["Credencial do Token Harbor não vinculada. Vincule uma chave em Configurações → Credenciais para consultar a cota gratuita compartilhada."];
  }
  return ["Credencial não vinculada. A consulta automática de cota permanece desativada até a autorização do usuário."];
}

function latest(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}
