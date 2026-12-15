import { Notification, app, shell } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  ActionResult,
  ActivityEvent,
  AlertRecord,
  AppDiagnostics,
  AppEvent,
  AppSettings,
  BootstrapData,
  CredentialTestResult,
  DashboardData,
  DeepPartial,
  ExportResult,
  GenericAdapterConfig,
  GenericAdapterInput,
  HistoryQuery,
  LiveUsage,
  ManualLimit,
  ManualLimitInput,
  ModelDetail,
  ModelListQuery,
  ModelSummary,
  NewCredentialNotice,
  OnboardingData,
  OpenCodeCredentialOption,
  Period,
  PluginStatus,
  ProviderDetail,
  ProviderSummary,
  QuotaLimit,
  SystemInfo,
  UsageQuery,
  UsageQueryResult,
  CredentialScan,
  ImportedCredentialSummary,
  SyncSummary,
  WorkspaceData,
} from "../shared/types";
import { getOpenCodePaths } from "./lib/paths";
import { AppDatabase } from "./lib/database";
import { Logger } from "./lib/logger";
import { safeErrorMessage } from "./lib/errors";
import { assertSafeUrl } from "./lib/http";
import { SettingsService } from "./services/settings";
import { CredentialVault, type SecretCipher } from "./services/vault";
import { OpenCodeDiscovery } from "./services/discovery";
import { CatalogService } from "./services/catalog";
import { OpenCodeImporter } from "./services/opencode-importer";
import { QuotaService } from "./services/quota-service";
import { UsageService } from "./services/usage-service";
import { AlertService } from "./services/alerts";
import { MonitorService } from "./services/monitor";
import { AdapterRegistry } from "./services/adapters/registry";
import type { AdapterContext } from "./services/adapters/types";
import { MissingCredentialError } from "./services/adapters/types";
import { GenericAdapter } from "./services/adapters/generic";
import { PluginManager } from "./services/plugin-manager";
import { ExportService, type BuiltExport } from "./services/exporter";
import { CredentialImportService } from "./services/credential-import";
import { WorkspaceService } from "./services/workspace";

export interface AppContextOptions {
  dataDir: string;
  appVersion: string;
  isPackaged: boolean;
  startedAt: string;
  cipher: SecretCipher;
  onOpenWindow: () => void;
}

export class AppContext {
  readonly db: AppDatabase;
  readonly logger: Logger;
  readonly settings: SettingsService;
  readonly vault: CredentialVault;
  readonly paths = getOpenCodePaths();
  readonly discovery: OpenCodeDiscovery;
  readonly catalog: CatalogService;
  readonly importer: OpenCodeImporter;
  readonly quota: QuotaService;
  readonly usage: UsageService;
  readonly alerts: AlertService;
  readonly monitor: MonitorService;
  readonly plugins: PluginManager;
  readonly exporter: ExportService;
  readonly credentials: CredentialImportService;
  readonly workspace: WorkspaceService;
  private readonly listeners = new Set<(event: AppEvent) => void>();
  private revision = 0;
  private pendingReasons = new Set<string>();
  private broadcastTimer: NodeJS.Timeout | null = null;
  private credentialScanTimer: NodeJS.Timeout | null = null;
  private credentialNotice: { newCount: number; changedCount: number; lastScanAt: string | null } = {
    newCount: 0,
    changedCount: 0,
    lastScanAt: null,
  };
  private readonly startedAt: string;

  constructor(private readonly options: AppContextOptions) {
    this.startedAt = options.startedAt;
    this.logger = new Logger(options.dataDir, "info");
    this.db = new AppDatabase(path.join(options.dataDir, "occ.db"));
    this.settings = new SettingsService(this.db);
    this.vault = new CredentialVault(this.db, options.cipher);
    this.discovery = new OpenCodeDiscovery(this.db, this.vault, this.logger);
    this.catalog = new CatalogService(this.db, this.logger);
    this.importer = new OpenCodeImporter(this.db, this.paths.databasePath, this.logger);
    this.plugins = new PluginManager({
      db: this.db,
      openCodeConfigDir: this.paths.configDir,
      logger: this.logger,
      onChange: (reason) => this.broadcast({ type: "plugin", reason }),
      recordActivity: (input) => this.recordPluginCapture(input),
    });
    this.alerts = new AlertService({
      db: this.db,
      settings: this.settings,
      logger: this.logger,
      recordActivity: (event) => this.recordActivity(event),
      onAlert: (alert) => this.broadcast({ type: "alert", alert }),
      sendNative: (alert) => this.sendNativeNotification(alert),
      getProviderName: (providerID) => this.catalog.getProviderName(providerID),
    });

    let monitorRef: MonitorService | null = null;
    this.quota = new QuotaService({
      db: this.db,
      settings: this.settings,
      vault: this.vault,
      catalog: this.catalog,
      registry: new AdapterRegistry(),
      logger: this.logger,
      getClient: () => monitorRef?.getClient() ?? null,
      recordActivity: (event) => this.recordActivity(event),
      onChanged: (reason) => this.broadcast({ type: "data-changed", reason }),
    });
    this.usage = new UsageService({
      db: this.db,
      settings: this.settings,
      catalog: this.catalog,
      quota: this.quota,
      vault: this.vault,
      registry: new AdapterRegistry(),
      getConnection: () => this.discovery.getStatus(),
      getActiveSessions: () => monitorRef?.getActiveSessions() ?? [],
    });
    this.monitor = new MonitorService({
      db: this.db,
      settings: this.settings,
      vault: this.vault,
      discovery: this.discovery,
      catalog: this.catalog,
      importer: this.importer,
      quota: this.quota,
      alerts: this.alerts,
      usage: this.usage,
      logger: this.logger,
      broadcast: (event) => this.broadcast(event),
      broadcastLive: (live) => this.broadcastLive(live),
      recordActivitySafe: (event) => this.recordActivity(event),
    });
    monitorRef = this.monitor;
    this.exporter = new ExportService(this.db, this.settings, this.catalog);
    this.credentials = new CredentialImportService({
      db: this.db,
      vault: this.vault,
      settings: this.settings,
      logger: this.logger,
      registry: new AdapterRegistry(),
      getClient: () => this.monitor.getClient(),
      paths: this.paths,
      catalogCounts: () => ({
        providers: this.listProviders().length,
        models: this.catalog.modelCount(),
      }),
      recordActivity: (input) => {
        this.recordActivity({
          id: `act_${crypto.randomUUID()}`,
          at: new Date().toISOString(),
          kind: "credential",
          severity: input.severity,
          title: input.title,
          detail: input.detail,
          providerID: input.providerID,
          source: "system",
        });
      },
    });
    this.workspace = new WorkspaceService({
      db: this.db,
      catalog: this.catalog,
      getActiveSessions: () => this.monitor.getActiveSessions(),
      getSessionLiveState: (sessionID) => this.monitor.getSessionLiveState(sessionID),
      getClient: () => this.monitor.getClient(),
      isPaused: () => this.monitor.isPaused(),
    });
    this.logger.info("Contexto inicializado", {
      dataDir: options.dataDir,
      vault: this.vault.backend(),
      encryption: this.vault.isAvailable(),
    });
  }

  async start(): Promise<void> {
    await this.plugins.startTelemetryServer();
    await this.monitor.start();
    this.startCredentialWatcher();
  }

  shutdown(): void {
    if (this.broadcastTimer) {
      clearTimeout(this.broadcastTimer);
      this.broadcastTimer = null;
    }
    if (this.credentialScanTimer) {
      clearInterval(this.credentialScanTimer);
      this.credentialScanTimer = null;
    }
    this.monitor.stop();
    this.plugins.stopTelemetryServer();
    try {
      this.db.close();
    } catch {
      // ignore
    }
  }

  onEvent(listener: (event: AppEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  broadcast(input: Omit<AppEvent, "revision" | "at"> & { revision?: number; at?: string }): void {
    if (input.type === "data-changed") {
      this.pendingReasons.add(input.reason ?? "data-changed");
      if (this.broadcastTimer) return;
      this.broadcastTimer = setTimeout(() => {
        this.broadcastTimer = null;
        const reason = [...this.pendingReasons].join(",");
        this.pendingReasons.clear();
        this.emit({ type: "data-changed", reason });
      }, 180);
      return;
    }
    this.emit(input);
  }

  broadcastLive(live: LiveUsage): void {
    this.emit({ type: "live", live });
  }

  private emit(input: Omit<AppEvent, "revision" | "at"> & { revision?: number; at?: string }): void {
    this.revision += 1;
    const event: AppEvent = {
      ...input,
      revision: input.revision ?? this.revision,
      at: input.at ?? new Date().toISOString(),
    };
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // ignore renderer listener failures
      }
    }
  }

  private recordActivity(event: ActivityEvent): void {
    this.db.insertActivity(event);
    this.broadcast({ type: "data-changed", reason: "activity" });
  }

  private recordPluginCapture(input: { providerID: string; at: string; status: number; retryAfter?: string }): void {
    if (input.status !== 429) {
      this.broadcast({ type: "data-changed", reason: "plugin-telemetry" });
      return;
    }
    const providerName = this.catalog.getProviderName(input.providerID);
    const recent = this.db.listActivity({ providerID: input.providerID, kind: "error", limit: 1 });
    if (recent[0] && Date.now() - Date.parse(recent[0].at) < 5 * 60_000) return;
    this.recordActivity({
      id: `act_${crypto.randomUUID()}`,
      at: input.at,
      kind: "error",
      severity: "warning",
      title: `${providerName}: limite de requisições atingido`,
      detail: `O provedor respondeu HTTP 429${input.retryAfter ? ` com Retry-After de ${input.retryAfter}` : ""}. Capturado por cabeçalhos reais, sem requisição artificial.`,
      providerID: input.providerID,
      source: "plugin",
    });
  }

  private sendNativeNotification(alert: AlertRecord): boolean {
    try {
      if (!Notification.isSupported()) return false;
      const notification = new Notification({
        title: alert.title,
        body: alert.message.slice(0, 240),
        silent: false,
        urgency: alert.severity === "error" ? "critical" : "normal",
      });
      notification.on("click", () => this.options.onOpenWindow());
      notification.show();
      return true;
    } catch {
      return false;
    }
  }

  getBootstrap(): BootstrapData {
    const settings = this.settings.get();
    return {
      settings,
      connection: this.discovery.getStatus(),
      sync: this.monitor.getSyncStatus(),
      plugin: this.plugins.getStatus(),
      system: this.getSystemInfo(),
      alertsUnread: this.alerts.unread(),
      timezone: settings.timezone,
      startupComplete: true,
      monitoringPaused: this.monitor.isPaused(),
      onboarding: this.onboardingStatus(),
      credentialNotice: this.credentialNotice,
    };
  }

  private onboardingStatus(): { needed: boolean; completedAt: string | null } {
    const completedAt = this.settings.get().credentials.onboardingCompletedAt;
    return { needed: !completedAt, completedAt };
  }

  async getOnboarding(): Promise<OnboardingData> {
    const scan = await this.credentials.scan();
    const status = this.onboardingStatus();
    return { needed: status.needed, completedAt: status.completedAt, scan };
  }

  async completeOnboarding(action: "import" | "later"): Promise<SyncSummary> {
    const now = new Date().toISOString();
    if (action === "import") {
      const summary = await this.syncFromOpenCode();
      this.settings.update({ credentials: { onboardingCompletedAt: now } });
      this.broadcast({ type: "data-changed", reason: "onboarding" });
      return summary;
    }
    this.settings.update({ credentials: { onboardingCompletedAt: now } });
    this.broadcast({ type: "data-changed", reason: "onboarding" });
    const counts = this.credentialsCounts();
    return {
      ok: true,
      message: "Configuração adiada. Use “Atualizar e importar” quando quiser importar suas credenciais.",
      at: now,
      providers: counts.providers,
      models: counts.models,
      imported: 0,
      updated: 0,
      unchanged: 0,
      removed: 0,
      failed: 0,
      outcomes: [],
    };
  }

  scanCredentials(): Promise<CredentialScan> {
    return this.credentials.scan();
  }

  async importCredentials(ids?: string[]): Promise<SyncSummary> {
    const list = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string").slice(0, 200) : undefined;
    const summary = await this.credentials.importCredentials(list);
    const providerIDs = [...new Set(summary.outcomes.filter((item) => item.status === "imported" || item.status === "updated").map((item) => item.providerID))];
    if (providerIDs.length) await this.refreshQuotaProviders(providerIDs);
    this.broadcast({ type: "data-changed", reason: "credential-import" });
    return summary;
  }

  async syncFromOpenCode(): Promise<SyncSummary> {
    const summary = await this.credentials.importCredentials();
    const providerIDs = [...new Set(summary.outcomes.filter((item) => item.status === "imported" || item.status === "updated").map((item) => item.providerID))];
    if (providerIDs.length) await this.refreshQuotaProviders(providerIDs);
    if (!this.monitor.isPaused()) {
      try {
        await this.monitor.syncNow();
      } catch (error) {
        this.logger.warn("Falha ao sincronizar após importação", { error: safeErrorMessage(error) });
      }
    }
    const counts = this.credentialsCounts();
    summary.providers = counts.providers;
    summary.models = counts.models;
    summary.message = `Sincronização concluída: ${counts.providers} provedor(es), ${counts.models} modelo(s), ${summary.imported} nova(s), ${summary.updated} atualizada(s), ${summary.unchanged} sem alteração${summary.removed ? `, ${summary.removed} ausente(s) na origem` : ""}${summary.failed ? `, ${summary.failed} falha(s)` : ""}.`;
    this.credentialNotice = { newCount: 0, changedCount: 0, lastScanAt: summary.at };
    this.broadcast({ type: "credential-notice", credentialNotice: this.credentialNotice });
    this.broadcast({ type: "data-changed", reason: "credential-sync" });
    return summary;
  }

  async checkNewCredentials(): Promise<NewCredentialNotice> {
    return this.refreshCredentialNotice();
  }

  listImportedCredentials(): ImportedCredentialSummary[] {
    return this.credentials.listImported();
  }

  dismissCredentialNotice(dismissed: boolean): AppSettings {
    const settings = this.settings.update({ credentials: { notifyDismissed: dismissed === true } });
    this.broadcast({ type: "data-changed", reason: "settings" });
    return settings;
  }

  getWorkspace(): WorkspaceData {
    return this.workspace.getWorkspace();
  }

  private credentialsCounts(): { providers: number; models: number } {
    return { providers: this.listProviders().length, models: this.catalog.modelCount() };
  }

  private startCredentialWatcher(): void {
    if (this.credentialScanTimer) clearInterval(this.credentialScanTimer);
    const interval = Math.max(30_000, this.settings.get().credentials.scanIntervalMs);
    void this.refreshCredentialNotice();
    this.credentialScanTimer = setInterval(() => {
      if (this.monitor.isPaused()) return;
      void this.refreshCredentialNotice();
    }, interval);
  }

  private async refreshCredentialNotice(): Promise<NewCredentialNotice> {
    try {
      const notice = await this.credentials.checkForNew();
      this.credentialNotice = {
        newCount: notice.newCount,
        changedCount: notice.changedCount,
        lastScanAt: notice.detectedAt,
      };
      const settings = this.settings.get();
      if (
        (notice.newCount || notice.changedCount) &&
        settings.credentials.notifyOnNew &&
        !settings.credentials.notifyDismissed
      ) {
        this.broadcast({ type: "credential-notice", credentialNotice: this.credentialNotice });
        this.broadcast({
          type: "toast",
          toast: {
            kind: "info",
            title: "Novas credenciais encontradas",
            message: `${notice.newCount} nova(s) e ${notice.changedCount} alterada(s). Importe com “Atualizar e importar”.`,
          },
        });
      }
      return notice;
    } catch (error) {
      this.logger.warn("Verificação de credenciais falhou", { error: safeErrorMessage(error) });
      return { detectedAt: new Date().toISOString(), newCount: 0, changedCount: 0, credentials: [] };
    }
  }

  getSystemInfo(): SystemInfo {
    let databaseBytes = 0;
    try {
      databaseBytes = fs.statSync(this.db.filePath).size;
    } catch {
      databaseBytes = 0;
    }
    return {
      appVersion: this.options.appVersion,
      openCodeVersion: this.discovery.getStatus().version,
      electronVersion: process.versions.electron ?? "desconhecido",
      nodeVersion: process.versions.node,
      platform: `${process.platform} ${process.arch}`,
      dataDir: this.options.dataDir,
      databasePath: this.db.filePath,
      databaseBytes,
      historyRows: this.db.getUsageCount(),
      vaultBackend: this.vault.backend(),
      encryptionAvailable: this.vault.isAvailable(),
      safeStorageBackend: this.options.cipher.isAvailable() ? this.vault.backend() : null,
      startedAt: this.startedAt,
      isPackaged: this.options.isPackaged,
    };
  }

  getDashboard(period: Period): DashboardData {
    return this.usage.getDashboard(period);
  }

  listProviders(): ProviderSummary[] {
    return this.usage.buildProviderSummaries();
  }

  getProvider(providerID: string, period: Period = "7d"): ProviderDetail | null {
    assertProviderID(providerID);
    return this.usage.getProviderDetail(providerID, period);
  }

  listModels(query: ModelListQuery): ModelSummary[] {
    return this.usage.listModels(query);
  }

  getModel(providerID: string, modelID: string, period: Period = "7d"): ModelDetail | null {
    assertProviderID(providerID);
    if (!modelID || typeof modelID !== "string" || modelID.length > 300) throw new Error("Modelo inválido.");
    return this.usage.getModelDetail(providerID, modelID, period);
  }

  listQuotas(): QuotaLimit[] {
    return this.usage.listQuotas();
  }

  getUsage(query: UsageQuery): UsageQueryResult {
    return this.usage.getUsage(query);
  }

  listActivity(query: Parameters<UsageService["listActivity"]>[0]) {
    return this.usage.listActivity(query);
  }

  listAlerts(): AlertRecord[] {
    return this.alerts.list();
  }

  getSettings(): AppSettings {
    return this.settings.get();
  }

  updateSettings(patch: DeepPartial<AppSettings>): AppSettings {
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new Error("Configurações inválidas.");
    const previous = this.settings.get();
    const next = this.settings.update(patch);
    const providerChanges = changedProviders(previous, next);
    this.broadcast({ type: "data-changed", reason: "settings" });
    if (
      previous.opencode.mode !== next.opencode.mode ||
      previous.opencode.manualURL !== next.opencode.manualURL ||
      previous.opencode.autoDiscover !== next.opencode.autoDiscover
    ) {
      void this.monitor.rediscover();
    } else if (providerChanges.length) {
      void this.refreshQuotaProviders(providerChanges);
    }
    if (previous.credentials?.scanIntervalMs !== next.credentials.scanIntervalMs) {
      this.startCredentialWatcher();
    }
    if (!previous.credentials?.autoImport && next.credentials.autoImport) {
      void this.syncFromOpenCode();
    }
    this.applyLoginItem(next.startup.launchAtLogin);
    return next;
  }

  async rediscover() {
    await this.monitor.rediscover();
    return this.discovery.getStatus();
  }

  async syncNow(): Promise<ActionResult> {
    if (this.monitor.isPaused()) return { ok: false, message: "O monitoramento está pausado. Retome para sincronizar." };
    await this.monitor.syncNow();
    return { ok: true, message: "Sincronização concluída com os dados reais disponíveis." };
  }

  async setMonitoringPaused(paused: boolean): Promise<ActionResult> {
    await this.monitor.setPaused(paused);
    return { ok: true, message: paused ? "Monitoramento pausado." : "Monitoramento retomado." };
  }

  async saveOpenCodePassword(password: string): Promise<ActionResult> {
    if (typeof password !== "string" || password.length < 8 || password.length > 500) {
      return { ok: false, message: "Senha local inválida." };
    }
    if (!this.vault.isAvailable()) return { ok: false, message: "A proteção do sistema operacional não está disponível." };
    this.vault.set("opencode-service", password.trim(), "Senha da API local do OpenCode", "manual");
    await this.monitor.rediscover();
    return { ok: true, message: "Senha local armazenada no cofre protegido pelo Windows." };
  }

  async testCredential(providerID: string): Promise<CredentialTestResult> {
    assertProviderID(providerID);
    const settings = this.settings.get();
    const registry = new AdapterRegistry();
    const adapter = registry.resolve(providerID, settings);
    if (adapter.id === "unsupported") return { ok: false, message: "Não há verificação de cota disponível para este provedor." };
    const credential = this.vault.get(providerID);
    if (adapter.requiresCredential && !credential) {
      return { ok: false, message: "Nenhuma credencial vinculada a este provedor." };
    }
    const context = this.adapterContext(providerID, settings, credential);
    return adapter.testCredential(context);
  }

  async listOpenCodeCredentials(): Promise<OpenCodeCredentialOption[]> {
    const client = this.monitor.getClient();
    if (!client) throw new Error("Conecte o OpenCode Desktop primeiro.");
    const raw = await client.listCredentials();
    const registry = new AdapterRegistry();
    return raw
      .map((credential) => {
        const secret = credential.value?.key ?? credential.value?.access ?? credential.value?.refresh ?? null;
        if (!secret) return null;
        const integrationID = credential.integrationID ?? credential.id;
        const option: OpenCodeCredentialOption = {
          id: credential.id,
          integrationID,
          label: credential.label || integrationID,
          active: credential.active !== false,
          type: credential.value?.key ? "key" : credential.value?.access ? "oauth" : "external",
          masked: maskPreview(secret),
          compatibleProviders: registry.compatibleProviders(integrationID, credential.value?.key ?? secret),
        };
        return option;
      })
      .filter((option): option is OpenCodeCredentialOption => Boolean(option));
  }

  async linkOpenCodeCredential(providerID: string, credentialID: string): Promise<ActionResult> {
    assertProviderID(providerID);
    if (typeof credentialID !== "string" || !credentialID || credentialID.length > 200) return { ok: false, message: "Credencial inválida." };
    const settings = this.settings.get();
    const registry = new AdapterRegistry();
    const adapter = registry.resolve(providerID, settings);
    if (!adapter.requiresCredential) {
      return { ok: false, message: "Este provedor não usa uma credencial manual para consultar cotas." };
    }
    const client = this.monitor.getClient();
    if (!client) return { ok: false, message: "Conecte o OpenCode Desktop primeiro." };
    const raw = await client.listCredentials();
    const selected = raw.find((credential) => credential.id === credentialID);
    if (!selected) return { ok: false, message: "Credencial não encontrada no OpenCode." };
    const secret = selected.value?.key ?? selected.value?.access;
    if (!secret) return { ok: false, message: "A credencial selecionada não contém um segredo utilizável." };
    const prefixes = adapter.credentialPrefixes ?? [];
    if (prefixes.length && !prefixes.some((prefix) => secret.startsWith(prefix))) {
      return {
        ok: false,
        message: "O formato da credencial não corresponde a este provedor. Nenhum dado foi copiado.",
      };
    }
    try {
      this.vault.set(providerID, secret, `${selected.label || providerID} (OpenCode)`, "opencode");
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
    this.recordActivity({
      id: `act_${crypto.randomUUID()}`,
      at: new Date().toISOString(),
      kind: "credential",
      severity: "success",
      title: "Credencial importada do OpenCode",
      detail: `Credencial protegida pelo Windows vinculada a ${this.catalog.getProviderName(providerID)}. O valor não é exibido nem registrado.`,
      providerID,
      source: "system",
    });
    void this.refreshQuotaProviders([providerID]);
    return { ok: true, message: "Credencial copiada com autorização explícita e armazenada de forma criptografada." };
  }

  async saveCredential(providerID: string, secret: string, label?: string): Promise<ActionResult> {
    assertProviderID(providerID);
    if (typeof secret !== "string") return { ok: false, message: "Credencial inválida." };
    const trimmed = secret.trim();
    if (trimmed.length < 8) return { ok: false, message: "A credencial é curta demais." };
    const settings = this.settings.get();
    const registry = new AdapterRegistry();
    const adapter = registry.resolve(providerID, settings);
    if (adapter.id === "unsupported" && !settings.genericAdapters.some((config) => config.providerID === providerID)) {
      return { ok: false, message: "Este provedor não possui adaptador de cota para usar uma credencial." };
    }
    const prefixes = adapter.credentialPrefixes ?? [];
    if (prefixes.length && !prefixes.some((prefix) => trimmed.startsWith(prefix))) {
      return { ok: false, message: "O formato da chave não corresponde ao provedor selecionado." };
    }
    try {
      this.vault.set(providerID, trimmed, typeof label === "string" && label.trim() ? label.trim() : `${this.catalog.getProviderName(providerID)} — chave manual`, "manual");
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
    void this.refreshQuotaProviders([providerID]);
    return { ok: true, message: "Credencial armazenada com criptografia do sistema operacional." };
  }

  removeCredential(providerID: string): ActionResult {
    assertProviderID(providerID);
    if (providerID === "opencode-service") {
      this.vault.remove(providerID);
      void this.monitor.rediscover();
      return { ok: true, message: "Senha local removida do cofre." };
    }
    const removed = this.vault.remove(providerID);
    if (!removed) return { ok: false, message: "Nenhuma credencial estava vinculada." };
    this.quota.seedProvider(providerID);
    void this.refreshQuotaProviders([providerID]);
    return { ok: true, message: "Credencial removida do cofre." };
  }

  setProviderMonitoring(providerID: string, enabled: boolean): ActionResult {
    assertProviderID(providerID);
    const settings = this.settings.get();
    const disabled = new Set(settings.monitoringDisabled);
    if (enabled) disabled.delete(providerID);
    else disabled.add(providerID);
    this.settings.update({ monitoringDisabled: [...disabled] });
    this.broadcast({ type: "data-changed", reason: "monitoring" });
    if (enabled) void this.refreshQuotaProviders([providerID]);
    return { ok: true, message: enabled ? "Monitoramento ativado para o provedor." : "Monitoramento desativado para o provedor." };
  }

  saveManualLimit(input: ManualLimitInput): ActionResult {
    if (!input || typeof input !== "object") return { ok: false, message: "Limite inválido." };
    assertProviderID(input.providerID);
    const total = Number(input.total);
    if (!Number.isFinite(total) || total <= 0) return { ok: false, message: "O total do limite deve ser maior que zero." };
    if (!["minute", "hour", "day", "week", "month"].includes(input.period)) return { ok: false, message: "Período inválido." };
    const now = new Date().toISOString();
    const current = this.settings.get();
    const existing = input.id ? current.manualLimits.find((limit) => limit.id === input.id) : undefined;
    const limit: ManualLimit = {
      id: existing?.id ?? `ml_${crypto.randomUUID()}`,
      providerID: input.providerID,
      providerName: this.catalog.getProviderName(input.providerID),
      modelID: typeof input.modelID === "string" && input.modelID ? input.modelID.slice(0, 300) : undefined,
      project: typeof input.project === "string" ? input.project.slice(0, 120) : undefined,
      type: input.type,
      unit: input.unit,
      total,
      period: input.period,
      timezone: typeof input.timezone === "string" ? input.timezone : this.settings.get().timezone,
      resetAt: input.resetAt,
      notes: typeof input.notes === "string" ? input.notes.slice(0, 500) : undefined,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    const manualLimits = existing
      ? current.manualLimits.map((item) => (item.id === existing.id ? limit : item))
      : [...current.manualLimits, limit];
    this.settings.update({ manualLimits });
    this.recordActivity({
      id: `act_${crypto.randomUUID()}`,
      at: now,
      kind: "limit.change",
      severity: "info",
      title: existing ? "Limite manual atualizado" : "Limite manual configurado",
      detail: `${this.catalog.getProviderName(limit.providerID)} · ${limit.type} · ${limit.total}.`,
      providerID: limit.providerID,
      modelID: limit.modelID,
      source: "system",
    });
    void this.refreshQuotaProviders([limit.providerID]);
    return { ok: true, message: "Limite manual salvo." };
  }

  deleteManualLimit(id: string): ActionResult {
    if (typeof id !== "string" || !id) return { ok: false, message: "Limite inválido." };
    const current = this.settings.get();
    const target = current.manualLimits.find((limit) => limit.id === id);
    if (!target) return { ok: false, message: "Limite manual não encontrado." };
    this.settings.update({ manualLimits: current.manualLimits.filter((limit) => limit.id !== id) });
    void this.refreshQuotaProviders([target.providerID]);
    return { ok: true, message: "Limite manual removido." };
  }

  saveGenericAdapter(input: GenericAdapterInput): ActionResult {
    if (!input || typeof input !== "object") return { ok: false, message: "Adaptador inválido." };
    assertProviderID(input.providerID);
    try {
      assertSafeUrl(input.endpoint, true);
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
    const now = new Date().toISOString();
    const current = this.settings.get();
    const existing = input.id ? current.genericAdapters.find((item) => item.id === input.id) : undefined;
    const { key: _keyInput, ...safeInput } = input;
    const config: GenericAdapterConfig = {
      ...safeInput,
      id: existing?.id ?? `ga_${crypto.randomUUID()}`,
      providerName: input.providerName || this.catalog.getProviderName(input.providerID),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    const genericAdapters = existing
      ? current.genericAdapters.map((item) => (item.id === existing.id ? config : item))
      : [...current.genericAdapters, config];
    if (typeof input.key === "string" && input.key.trim()) {
      try {
        this.vault.set(input.providerID, input.key, `${config.label} (adaptador)`, "manual");
      } catch (error) {
        return { ok: false, message: safeErrorMessage(error) };
      }
    }
    this.settings.update({ genericAdapters });
    this.recordActivity({
      id: `act_${crypto.randomUUID()}`,
      at: now,
      kind: "limit.change",
      severity: "info",
      title: existing ? "Adaptador genérico atualizado" : "Adaptador genérico criado",
      detail: `${config.providerName} · ${config.label}`,
      providerID: config.providerID,
      source: "system",
    });
    void this.refreshQuotaProviders([config.providerID]);
    return { ok: true, message: "Adaptador genérico salvo." };
  }

  deleteGenericAdapter(id: string): ActionResult {
    if (typeof id !== "string" || !id) return { ok: false, message: "Adaptador inválido." };
    const current = this.settings.get();
    const config = current.genericAdapters.find((item) => item.id === id);
    if (!config) return { ok: false, message: "Adaptador não encontrado." };
    this.settings.update({ genericAdapters: current.genericAdapters.filter((item) => item.id !== id) });
    void this.refreshQuotaProviders([config.providerID]);
    return { ok: true, message: "Adaptador removido." };
  }

  async testGenericAdapter(input: GenericAdapterInput): Promise<CredentialTestResult> {
    try {
      assertSafeUrl(input.endpoint, true);
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
    const settings = this.settings.get();
    const now = new Date().toISOString();
    const { key: _keyInput, ...safeInput } = input;
    const config: GenericAdapterConfig = {
      ...safeInput,
      id: input.id || "ga_test",
      enabled: true,
      createdAt: now,
      updatedAt: now,
    };
    const tempSettings: AppSettings = {
      ...settings,
      genericAdapters: [...settings.genericAdapters.filter((item) => item.id !== config.id), config],
    };
    const credential = typeof input.key === "string" && input.key.trim() ? input.key.trim() : this.vault.get(config.providerID);
    const context: AdapterContext = {
      providerID: config.providerID,
      providerName: config.providerName || config.providerID,
      credential,
      now: new Date(),
      settings: tempSettings,
      db: this.db,
      logger: this.logger,
      opencodeClient: this.monitor.getClient(),
      getCredential: (providerID) => this.vault.get(providerID),
    };
    const adapter = new GenericAdapter();
    try {
      const outcome = await adapter.fetch(context);
      const limit = outcome.limits[0];
      return {
        ok: outcome.limits.length > 0,
        message: outcome.limits.length
          ? "Endpoint respondeu e o mapeamento foi resolvido. Nada foi salvo."
          : outcome.notes[0] ?? "O endpoint respondeu, mas nenhum limite foi mapeado.",
        details: {
          limites: outcome.limits.length,
          usado: limit?.used ?? null,
          total: limit?.total ?? null,
          percentual: limit?.percentUsed ?? null,
          fonte: "adaptador genérico (teste)",
        },
      };
    } catch (error) {
      if (error instanceof MissingCredentialError) return { ok: false, message: "Credencial não vinculada para o teste." };
      return { ok: false, message: safeErrorMessage(error) };
    }
  }

  getPluginStatus(): PluginStatus {
    return this.plugins.getStatus();
  }

  installPlugin(): ActionResult {
    const result = this.plugins.install();
    return result;
  }

  removePlugin(): ActionResult {
    const result = this.plugins.remove();
    return result;
  }

  markAlertsRead(ids?: string[]): ActionResult {
    const list = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string").slice(0, 500) : undefined;
    this.alerts.markRead(list);
    this.broadcast({ type: "data-changed", reason: "alerts-read" });
    return { ok: true, message: "Alertas marcados como lidos." };
  }

  clearAlerts(): ActionResult {
    this.alerts.clear();
    this.broadcast({ type: "data-changed", reason: "alerts-cleared" });
    return { ok: true, message: "Central de notificações limpa." };
  }

  buildExport(query: HistoryQuery): BuiltExport {
    return this.exporter.build(query);
  }

  async exportHistory(query: HistoryQuery, savePath: string): Promise<ExportResult> {
    try {
      const built = this.buildExport(query);
      fs.writeFileSync(savePath, built.content, "utf8");
      return { ok: true, path: savePath, message: `Exportação concluída com ${built.rows} linha(s).`, rows: built.rows };
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
  }

  clearHistory(): ActionResult {
    this.db.clearUsage();
    this.broadcast({ type: "data-changed", reason: "history-cleared" });
    return { ok: true, message: "Histórico de uso local removido. As configurações e credenciais foram preservadas." };
  }

  getDiagnostics(): AppDiagnostics {
    const source = this.importer.probeSource();
    const settings = this.settings.get();
    return {
      connection: this.discovery.getStatus(),
      system: this.getSystemInfo(),
      sync: this.monitor.getSyncStatus(),
      plugin: this.plugins.getStatus(),
      database: {
        ok: true,
        message: "Banco local operacional com migrações aplicadas.",
        tables: this.db.getTableCount(),
        migrations: this.db.getMigrationCount(),
        lastMigration: this.db.getLastMigration(),
      },
      openCodeDatabase: {
        found: source.found,
        readable: source.readable,
        path: this.paths.databasePath,
        message: source.message,
        assistantMessages: source.assistantMessages,
        usageRows: this.db.getUsageCount(),
        cursorAt: this.importer.getLastCursorAt(),
        lastImportedAt: this.importer.getLastFullAt(),
      },
      quotaSources: this.usage.listProviderIDs().map((providerID) => {
        const state = this.quota.getState(providerID);
        const adapter = new AdapterRegistry().resolve(providerID, settings);
        return {
          providerID,
          providerName: this.catalog.getProviderName(providerID),
          adapter: adapter.name,
          reliability: state?.reliability ?? "unavailable",
          lastSyncAt: state?.observedAt ?? null,
          error: state?.lastError?.message ?? null,
        };
      }),
    };
  }

  async openExternal(url: string): Promise<void> {
    if (typeof url !== "string") throw new Error("URL inválida.");
    const parsed = assertSafeUrl(url, false);
    if (parsed.protocol !== "https:") throw new Error("Apenas links HTTPS oficiais podem ser abertos.");
    await shell.openExternal(parsed.toString());
  }

  quitApp(): void {
    app.quit();
  }

  private adapterContext(providerID: string, settings: AppSettings, credential: string | null): AdapterContext {
    return {
      providerID,
      providerName: this.catalog.getProviderName(providerID),
      credential,
      now: new Date(),
      settings,
      db: this.db,
      logger: this.logger,
      opencodeClient: this.monitor.getClient(),
      getCredential: (id) => this.vault.get(id),
    };
  }

  private async refreshQuotaProviders(providerIDs: string[]): Promise<void> {
    for (const providerID of providerIDs) {
      try {
        await this.quota.refreshProvider(providerID, true);
      } catch {
        // Errors are persisted and surfaced by the provider state.
      }
    }
    this.alerts.evaluate(this.usage.listQuotas());
    this.broadcast({ type: "data-changed", reason: "quota-refresh" });
  }

  private applyLoginItem(launchAtLogin: boolean): void {
    try {
      app.setLoginItemSettings({ openAtLogin: launchAtLogin, args: ["--hidden"] });
    } catch {
      // unsupported in development
    }
  }
}

export function createDpapiCipher(): SecretCipher {
  return {
    isAvailable: () => {
      try {
        return require("electron").safeStorage.isEncryptionAvailable();
      } catch {
        return false;
      }
    },
    encrypt: (value: string) => require("electron").safeStorage.encryptString(value) as Buffer,
    decrypt: (value: Uint8Array) => require("electron").safeStorage.decryptString(Buffer.from(value)) as string,
    backend: () =>
      process.platform === "win32"
        ? "DPAPI (Windows) via Electron safeStorage"
        : process.platform === "darwin"
          ? "Keychain (macOS) via Electron safeStorage"
          : "Secret Service (Linux) via Electron safeStorage",
  };
}

function assertProviderID(value: unknown): asserts value is string {
  if (typeof value !== "string" || !/^[a-zA-Z0-9._-]{1,80}$/.test(value)) throw new Error("Provedor inválido.");
}

function maskPreview(secret: string): string {
  if (secret.length <= 8) return `${secret.slice(0, 2)}${"•".repeat(6)}`;
  if (secret.length <= 16) return `${secret.slice(0, 4)}${"•".repeat(6)}${secret.slice(-2)}`;
  return `${secret.slice(0, 6)}${"•".repeat(8)}${secret.slice(-4)}`;
}

function changedProviders(previous: AppSettings, next: AppSettings): string[] {
  const ids = new Set<string>();
  if (JSON.stringify(previous.manualLimits) !== JSON.stringify(next.manualLimits)) {
    for (const limit of [...previous.manualLimits, ...next.manualLimits]) ids.add(limit.providerID);
  }
  if (JSON.stringify(previous.genericAdapters) !== JSON.stringify(next.genericAdapters)) {
    for (const config of [...previous.genericAdapters, ...next.genericAdapters]) ids.add(config.providerID);
  }
  for (const id of new Set([...previous.monitoringDisabled, ...next.monitoringDisabled])) ids.add(id);
  if (JSON.stringify(previous.alerts) !== JSON.stringify(next.alerts)) {
    for (const limit of [...previous.manualLimits, ...next.manualLimits]) ids.add(limit.providerID);
  }
  return [...ids];
}
