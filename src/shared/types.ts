/**
 * Shared domain types for Cabra (AI Control Center).
 * These types are used by the Electron main process and the renderer.
 * No secret material is ever part of these types.
 */

export type Reliability = "official" | "header" | "estimated" | "manual" | "unavailable";

export type LimitType =
  | "RPM"
  | "RPH"
  | "RPD"
  | "TPM"
  | "TPD"
  | "ITPM"
  | "OTPM"
  | "ASH"
  | "ASD"
  | "WEEKLY"
  | "MONTHLY"
  | "CREDITS"
  | "PLAN"
  | "SHARED"
  | "CUSTOM";

export type LimitUnit = "requests" | "tokens" | "usd" | "percent" | "count";

export type LimitScope = "account" | "provider" | "model" | "project" | "shared";

export type QuotaState = "healthy" | "warning" | "critical" | "exhausted" | "unknown";

export type Period = "today" | "24h" | "7d" | "30d" | "month" | "custom";

export type Granularity = "hour" | "day";

export interface UsageTotals {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  costUsd: number;
  lastUsedAt: string | null;
}

export interface UsageSeriesPoint {
  key: string;
  label: string;
  start: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  costUsd: number;
}

export interface ObservedMessage {
  id: string;
  sessionID: string;
  providerID: string;
  modelID: string;
  variant: string | null;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  createdAt: string;
  completedAt: string | null;
}

export interface QuotaLimit {
  key: string;
  providerID: string;
  providerName: string;
  modelID?: string;
  modelName?: string;
  label: string;
  description?: string;
  type: LimitType;
  unit: LimitUnit;
  scope: LimitScope;
  total?: number;
  used?: number;
  remaining?: number;
  percentUsed?: number;
  percentRemaining?: number;
  periodStart?: string;
  periodEnd?: string;
  resetAt?: string;
  resetSource: "api" | "header" | "documented" | "manual" | "estimated" | "unknown";
  reliability: Reliability;
  observedAt: string;
  source: string;
  state: QuotaState;
  shared: boolean;
  exhausted?: boolean | null;
  notes?: string;
  accountLabel?: string;
  raw?: Record<string, string | number | boolean | null>;
}

export interface ProviderCredentialInfo {
  linked: boolean;
  source: "opencode" | "manual" | "none";
  label?: string;
  masked?: string;
  valid?: boolean | null;
  lastTestedAt?: string;
  lastError?: string;
}

export type ProviderConnection = "connected" | "detected" | "observed" | "error" | "disabled";

export interface AccountFact {
  key: string;
  label: string;
  value: string;
  unit?: "usd" | "requests" | "tokens" | "percent" | "count" | "text";
  detail?: string;
  reliability: Reliability;
  source: string;
  observedAt: string;
}

export interface ProviderSummary {
  id: string;
  name: string;
  integrationID?: string;
  package?: string;
  baseURL?: string;
  activation: "auto" | "enabled" | "disabled" | "observed";
  connection: ProviderConnection;
  monitoring: boolean;
  isLocal: boolean;
  observedOnly: boolean;
  adapterID: "openrouter" | "tokenharbor" | "groq" | "google" | "opencode" | "generic" | "unsupported";
  adapterName: string;
  officialPanelURL?: string;
  modelCount: number;
  observedModelCount: number;
  usage: UsageTotals;
  usageToday: UsageTotals;
  reliability: Reliability;
  quotaState: QuotaState;
  limits: QuotaLimit[];
  accountFacts: AccountFact[];
  freeModelIDs: string[];
  credential: ProviderCredentialInfo;
  lastSyncAt: string | null;
  lastUsedAt: string | null;
  errors: ProviderError[];
  notes: string[];
  sharedQuota: boolean;
  quotaStale: boolean;
  credentialMissing: boolean;
}

export interface ProviderError {
  id: string;
  at: string;
  status?: number;
  message: string;
  source: string;
  retryAfter?: string;
}

export interface ProviderDetail extends ProviderSummary {
  models: ModelSummary[];
  series: UsageSeriesPoint[];
  activity: ActivityEvent[];
  manualLimits: ManualLimit[];
  genericConfig?: GenericAdapterConfig;
  workspace?: OpenCodeWorkspaceInfo;
  activeSessions: ActiveSessionInfo[];
}

export interface ModelSummary {
  key: string;
  providerID: string;
  providerName: string;
  modelID: string;
  name: string;
  enabled: boolean;
  registered: boolean;
  observed: boolean;
  freeTier: boolean;
  status: "active" | "alpha" | "beta" | "deprecated" | "observed";
  costInputPerMillion?: number;
  costOutputPerMillion?: number;
  contextLimit?: number;
  outputLimit?: number;
  usage: UsageTotals;
  usageToday: UsageTotals;
  lastUsedAt: string | null;
  quota: QuotaLimit[];
  quotaState: QuotaState;
  sharedQuota: boolean;
  activeSessions: number;
}

export interface ModelDetail extends ModelSummary {
  series: UsageSeriesPoint[];
  sessions: SessionUsage[];
  errors: ProviderError[];
  provider: ProviderSummary;
}

export interface SessionUsage {
  id: string;
  modelID: string;
  providerID: string;
  requests: number;
  totalTokens: number;
  costUsd: number;
  firstUsedAt: string;
  lastUsedAt: string;
}

export interface ActiveSessionInfo {
  id: string;
  providerID: string;
  modelID: string;
  modelName: string;
  providerName: string;
  title?: string;
  /** Present only when OpenCode itself reports the session parent. */
  parentID?: string;
  /** Present only when OpenCode itself reports an agent identifier. */
  agentID?: string;
  startedAt: string;
  tokens: UsageTotals;
}

export interface OpenCodeWorkspaceInfo {
  name?: string;
  usageURL?: string;
  budgets: QuotaLimit[];
  go?: QuotaLimit[];
}

export interface UsageQuery {
  period: Period;
  from?: string;
  to?: string;
  providerID?: string;
  modelID?: string;
  groupBy: "provider" | "model" | "day" | "hour";
}

export interface UsageQueryResult {
  range: { from: string; to: string; label: string; granularity: Granularity };
  totals: UsageTotals;
  series: UsageSeriesPoint[];
  byProvider: Array<{ id: string; name: string; usage: UsageTotals }>;
  byModel: Array<{ key: string; providerID: string; providerName: string; modelID: string; name: string; usage: UsageTotals }>;
  byDay: UsageSeriesPoint[];
}

export interface DashboardData {
  generatedAt: string;
  lastSyncAt: string | null;
  nextSyncAt: string | null;
  monitoringPaused: boolean;
  connection: ConnectionStatus;
  counts: {
    providers: number;
    connectedProviders: number;
    models: number;
    observedModels: number;
    requestsToday: number;
    tokensToday: number;
  };
  usageToday: UsageTotals;
  usage7d: UsageTotals;
  quota: {
    total: number;
    official: number;
    header: number;
    estimated: number;
    manual: number;
    unavailable: number;
    nearLimit: number;
    exhausted: number;
    sharedAvailable: number;
  };
  providers: ProviderSummary[];
  topModels: ModelSummary[];
  series: UsageSeriesPoint[];
  series7d: UsageSeriesPoint[];
  nearLimit: QuotaLimit[];
  current: ActiveSessionInfo | null;
  alertsUnread: number;
  alerts: AlertRecord[];
  recentActivity: ActivityEvent[];
}

export type ActivityKind =
  | "usage"
  | "model.selected"
  | "session"
  | "quota.refresh"
  | "quota.reset"
  | "quota.alert"
  | "connection"
  | "error"
  | "plugin"
  | "credential"
  | "limit.change"
  | "sync"
  | "provider";

export interface ActivityEvent {
  id: string;
  at: string;
  kind: ActivityKind;
  severity: "info" | "success" | "warning" | "error";
  title: string;
  detail?: string;
  providerID?: string;
  modelID?: string;
  sessionID?: string;
  source: "opencode.event" | "opencode.db" | "provider.api" | "plugin" | "system";
  metadata?: Record<string, string | number | boolean | null>;
}

export type AlertKind =
  | "quota.threshold"
  | "quota.exhausted"
  | "quota.reset"
  | "provider.disconnected"
  | "provider.reconnected"
  | "credential.invalid"
  | "model.unavailable"
  | "limit.changed"
  | "sync.failed"
  | "plugin.needed";

export interface AlertRecord {
  id: string;
  createdAt: string;
  kind: AlertKind;
  severity: "info" | "success" | "warning" | "error";
  title: string;
  message: string;
  providerID?: string;
  modelID?: string;
  limitKey?: string;
  threshold?: number;
  occurrenceKey: string;
  read: boolean;
  dismissed: boolean;
  nativeShown: boolean;
}

export interface AlertSettings {
  enabled: boolean;
  thresholds: number[];
  native: boolean;
  providerDisconnect: boolean;
  syncFailure: boolean;
  quotaReset: boolean;
  limitChange: boolean;
}

export interface AppSettings {
  theme: "dark" | "light" | "system";
  timezone: string;
  opencode: {
    mode: "auto" | "manual";
    manualURL: string;
    autoDiscover: boolean;
    pollIntervalMs: number;
    captureEvents: boolean;
  };
  sync: {
    openRouterMs: number;
    tokenHarborMs: number;
    genericMs: number;
    usageRescanMs: number;
    staleAfterMs: number;
  };
  alerts: AlertSettings;
  startup: {
    launchAtLogin: boolean;
    minimizeToTray: boolean;
    startMonitoring: boolean;
  };
  privacy: {
    storeSessionIDs: boolean;
    retentionDays: number;
    telemetryEnabled: boolean;
  };
  monitoringDisabled: string[];
  manualLimits: ManualLimit[];
  genericAdapters: GenericAdapterConfig[];
  credentials: CredentialImportSettings;
  mascots: MascotSettings;
}

export interface ManualLimit {
  id: string;
  providerID: string;
  providerName: string;
  modelID?: string;
  project?: string;
  type: LimitType;
  unit: LimitUnit;
  total: number;
  period: "minute" | "hour" | "day" | "week" | "month";
  timezone: string;
  resetAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GenericAdapterConfig {
  id: string;
  providerID: string;
  providerName: string;
  enabled: boolean;
  endpoint: string;
  method: "GET" | "POST";
  authType: "bearer" | "header" | "none";
  authHeader?: string;
  headers?: Record<string, string>;
  body?: string;
  limitType: LimitType;
  unit: LimitUnit;
  scope: LimitScope;
  label: string;
  paths: {
    used: string;
    total?: string;
    remaining?: string;
    resetAt?: string;
    periodStart?: string;
    periodEnd?: string;
    accountLabel?: string;
  };
  resetRule: "api" | "daily" | "weekly" | "monthly" | "rolling";
  resetTimezone: string;
  refreshMs: number;
  shared: boolean;
  officialPanelURL?: string;
  reliability: Extract<Reliability, "official" | "header" | "manual">;
  createdAt: string;
  updatedAt: string;
}

export interface OpenCodeCredentialOption {
  id: string;
  integrationID: string;
  label: string;
  active: boolean;
  type: "key" | "oauth" | "external";
  masked: string;
  compatibleProviders: string[];
}

export interface ConnectionStatus {
  state: "connected" | "disconnected" | "connecting" | "error";
  url: string | null;
  version: string | null;
  pid: number | null;
  hostname: string | null;
  authSource: "service-file" | "manual" | "none";
  desktopDetected: boolean;
  desktopPath: string | null;
  cliPath: string | null;
  configPath: string | null;
  databasePath: string | null;
  lastCheckedAt: string | null;
  lastConnectedAt: string | null;
  lastError: string | null;
  eventStream: "connected" | "disconnected" | "reconnecting" | "disabled";
  lastEventAt: string | null;
  reconnectAttempts: number;
  diagnostics: DiagnosticStep[];
}

export interface DiagnosticStep {
  id: string;
  label: string;
  state: "ok" | "warning" | "error" | "pending";
  detail: string;
}

export interface SyncStatus {
  running: boolean;
  lastSyncAt: string | null;
  lastFullSyncAt: string | null;
  nextSyncAt: string | null;
  lastError: string | null;
  progress: number;
  phase: string;
}

export interface PluginStatus {
  installed: boolean;
  enabled: boolean;
  path: string | null;
  configPath: string | null;
  pluginVersion: string | null;
  telemetryPort: number | null;
  telemetryTokenPresent: boolean;
  lastTelemetryAt: string | null;
  telemetryCount: number;
  headersCaptured: number;
  error: string | null;
  requiresRestart: boolean;
}

export interface SystemInfo {
  appVersion: string;
  openCodeVersion: string | null;
  electronVersion: string;
  nodeVersion: string;
  platform: string;
  dataDir: string;
  databasePath: string;
  databaseBytes: number;
  historyRows: number;
  vaultBackend: string;
  encryptionAvailable: boolean;
  safeStorageBackend: string | null;
  startedAt: string;
  isPackaged: boolean;
}

export interface CredentialTestResult {
  ok: boolean;
  message: string;
  accountLabel?: string;
  isFreeTier?: boolean;
  details?: Record<string, string | number | boolean | null>;
}

export interface ActionResult {
  ok: boolean;
  message: string;
}

export interface ExportResult {
  ok: boolean;
  canceled?: boolean;
  path?: string;
  message: string;
  rows?: number;
}

export interface HistoryQuery {
  format: "csv" | "json";
  period: Period;
  from?: string;
  to?: string;
  providerID?: string;
  modelID?: string;
}

export interface AppDiagnostics {
  connection: ConnectionStatus;
  system: SystemInfo;
  sync: SyncStatus;
  plugin: PluginStatus;
  database: {
    ok: boolean;
    message: string;
    tables: number;
    migrations: number;
    lastMigration: string | null;
  };
  openCodeDatabase: {
    found: boolean;
    readable: boolean;
    path: string;
    message: string;
    assistantMessages: number;
    usageRows: number;
    cursorAt: string | null;
    lastImportedAt: string | null;
  };
  quotaSources: Array<{
    providerID: string;
    providerName: string;
    adapter: string;
    reliability: Reliability;
    lastSyncAt: string | null;
    error: string | null;
  }>;
}

export interface BootstrapData {
  settings: AppSettings;
  connection: ConnectionStatus;
  sync: SyncStatus;
  plugin: PluginStatus;
  system: SystemInfo;
  alertsUnread: number;
  timezone: string;
  startupComplete: boolean;
  monitoringPaused: boolean;
  onboarding: { needed: boolean; completedAt: string | null };
  credentialNotice: { newCount: number; changedCount: number; lastScanAt: string | null };
}

export interface ProviderDetailQuery {
  providerID: string;
  period?: Period;
}

export interface ModelListQuery {
  providerID?: string;
  search?: string;
  includeObserved?: boolean;
  limit?: number;
  sort?: "tokens" | "requests" | "name" | "recent";
}

export interface ActivityQuery {
  limit?: number;
  providerID?: string;
  modelID?: string;
  kind?: ActivityKind;
  severity?: "info" | "success" | "warning" | "error";
  from?: string;
  to?: string;
  sessionID?: string;
}

export interface HistoryRow {
  at: string;
  providerID: string;
  providerName: string;
  modelID: string;
  modelName: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  costUsd: number;
}

export interface AppEvent {
  type: "data-changed" | "connection" | "sync" | "live" | "alert" | "plugin" | "toast" | "credential-notice";
  revision: number;
  at: string;
  reason?: string;
  connection?: ConnectionStatus;
  sync?: SyncStatus;
  plugin?: PluginStatus;
  live?: LiveUsage;
  alert?: AlertRecord;
  toast?: { kind: "info" | "success" | "warning" | "error"; title: string; message?: string };
  credentialNotice?: { newCount: number; changedCount: number; lastScanAt: string | null };
}

export interface LiveUsage {
  sessionID: string;
  providerID: string;
  modelID: string;
  modelName: string;
  providerName: string;
  tokens: UsageTotals;
  updatedAt: string;
  state: "running" | "idle";
}

/** API exposed by preload. No method returns raw credentials. */
export interface OccApi {
  getBootstrap(): Promise<BootstrapData>;
  getDashboard(period: Period): Promise<DashboardData>;
  listProviders(): Promise<ProviderSummary[]>;
  getProvider(query: ProviderDetailQuery): Promise<ProviderDetail>;
  listModels(query: ModelListQuery): Promise<ModelSummary[]>;
  getModel(providerID: string, modelID: string, period?: Period): Promise<ModelDetail>;
  listQuotas(): Promise<QuotaLimit[]>;
  getUsage(query: UsageQuery): Promise<UsageQueryResult>;
  listActivity(query: ActivityQuery): Promise<ActivityEvent[]>;
  listAlerts(): Promise<AlertRecord[]>;
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: DeepPartial<AppSettings>): Promise<AppSettings>;
  rediscover(): Promise<ConnectionStatus>;
  syncNow(): Promise<ActionResult>;
  setMonitoringPaused(paused: boolean): Promise<ActionResult>;
  saveOpenCodePassword(password: string): Promise<ActionResult>;
  testCredential(providerID: string): Promise<CredentialTestResult>;
  listOpenCodeCredentials(): Promise<OpenCodeCredentialOption[]>;
  linkOpenCodeCredential(providerID: string, credentialID: string): Promise<ActionResult>;
  saveCredential(providerID: string, key: string, label?: string): Promise<ActionResult>;
  removeCredential(providerID: string): Promise<ActionResult>;
  setProviderMonitoring(providerID: string, enabled: boolean): Promise<ActionResult>;
  saveManualLimit(input: ManualLimitInput): Promise<ActionResult>;
  deleteManualLimit(id: string): Promise<ActionResult>;
  saveGenericAdapter(input: GenericAdapterInput): Promise<ActionResult>;
  deleteGenericAdapter(id: string): Promise<ActionResult>;
  testGenericAdapter(input: GenericAdapterInput): Promise<CredentialTestResult>;
  getPluginStatus(): Promise<PluginStatus>;
  installPlugin(): Promise<ActionResult>;
  removePlugin(): Promise<ActionResult>;
  markAlertsRead(ids?: string[]): Promise<ActionResult>;
  clearAlerts(): Promise<ActionResult>;
  exportHistory(query: HistoryQuery): Promise<ExportResult>;
  clearHistory(): Promise<ActionResult>;
  getDiagnostics(): Promise<AppDiagnostics>;
  openExternal(url: string): Promise<void>;
  quitApp(): Promise<void>;
  onEvent(callback: (event: AppEvent) => void): () => void;
  // Automatic credential import & onboarding
  getOnboarding(): Promise<OnboardingData>;
  completeOnboarding(action: "import" | "later"): Promise<SyncSummary>;
  scanCredentials(): Promise<CredentialScan>;
  importCredentials(ids?: string[]): Promise<SyncSummary>;
  syncFromOpenCode(): Promise<SyncSummary>;
  checkNewCredentials(): Promise<NewCredentialNotice>;
  listImportedCredentials(): Promise<ImportedCredentialSummary[]>;
  dismissCredentialNotice(dismissed: boolean): Promise<AppSettings>;
  // Agent workspace
  getWorkspace(): Promise<WorkspaceData>;
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<unknown> ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K];
};

export interface ManualLimitInput extends Omit<ManualLimit, "id" | "createdAt" | "updatedAt" | "providerName"> {
  id?: string;
  providerName?: string;
}

export interface GenericAdapterInput extends Omit<GenericAdapterConfig, "id" | "createdAt" | "updatedAt"> {
  id?: string;
  key?: string;
}

// ---------------------------------------------------------------------------
// Automatic credential import (discovery → authorization → DPAPI import)
// ---------------------------------------------------------------------------

/** Where a detected credential was found. Never carries the secret itself. */
export type CredentialOrigin = "opencode-api" | "opencode-auth-file";

export interface DetectedCredential {
  /** Stable, non-secret identifier (provider + short fingerprint). */
  id: string;
  providerID: string;
  providerName: string;
  integrationID: string;
  label: string;
  /** Masked preview only — the full secret never crosses this boundary. */
  masked: string;
  origin: CredentialOrigin;
  active: boolean;
  /** True when a matching copy already lives in the DPAPI vault. */
  alreadyImported: boolean;
  /** True when the vault copy has a different fingerprint than the source. */
  changed: boolean;
  /** Adapter compatibility — false means no quota adapter consumes it. */
  importable: boolean;
  reason?: string;
  keyFormat: "key" | "oauth" | "external";
}

export interface CredentialSourceReport {
  id: CredentialOrigin | "opencode-install";
  label: string;
  available: boolean;
  detail: string;
}

export interface CredentialScan {
  scannedAt: string;
  sources: CredentialSourceReport[];
  credentials: DetectedCredential[];
  counts: {
    detected: number;
    new: number;
    changed: number;
    imported: number;
    removed: number;
    notImportable: number;
  };
  openCode: {
    installed: boolean;
    apiAvailable: boolean;
    version: string | null;
    providers: number;
    models: number;
  };
}

export interface ImportOutcome {
  providerID: string;
  providerName: string;
  status: "imported" | "updated" | "unchanged" | "skipped" | "failed";
  message: string;
}

export interface SyncSummary {
  ok: boolean;
  message: string;
  at: string;
  providers: number;
  models: number;
  imported: number;
  updated: number;
  unchanged: number;
  removed: number;
  failed: number;
  outcomes: ImportOutcome[];
}

export interface NewCredentialNotice {
  detectedAt: string;
  newCount: number;
  changedCount: number;
  credentials: DetectedCredential[];
}

export interface ImportedCredentialSummary {
  providerID: string;
  providerName: string;
  label: string;
  masked: string;
  importedAt: string;
  changed: boolean;
}

export interface OnboardingData {
  needed: boolean;
  completedAt: string | null;
  scan: CredentialScan;
}

export interface CredentialImportSettings {
  autoImport: boolean;
  notifyOnNew: boolean;
  notifyDismissed: boolean;
  scanIntervalMs: number;
  onboardingCompletedAt: string | null;
}

// ---------------------------------------------------------------------------
// Agent Workspace (derived from real sessions only)
// ---------------------------------------------------------------------------

export type AgentState = "idle" | "working" | "analyzing" | "tools" | "waiting" | "done" | "failed" | "interrupted";

/**
 * What the observed record actually is. A session is a task, never an agent,
 * unless OpenCode reports an agent identifier for it. A parent ID proves a
 * subagent relationship.
 */
export type WorkspaceEntity = "agent" | "subagent" | "session";

export interface AgentNode {
  /** Stable identity used by React keys and reconciliation. */
  id: string;
  sessionID: string;
  parentSessionID: string | null;
  agentID: string | null;
  entity: WorkspaceEntity;
  title: string | null;
  providerID: string;
  providerName: string;
  modelID: string;
  modelName: string;
  role: string;
  roleSlug: string;
  /** Short, human-readable explanation of the identity evidence. */
  roleEvidence: string | null;
  state: AgentState;
  startedAt: string;
  updatedAt: string;
  durationMs: number;
  tokens: UsageTotals;
  source: "active" | "history";
}

export interface WorkspaceIntegration {
  id: string;
  label: string;
  available: boolean;
  telemetry: "full" | "partial" | "none";
  detail: string;
}

export interface WorkspaceData {
  generatedAt: string;
  active: AgentNode[];
  recent: AgentNode[];
  counts: {
    active: number;
    idle: number;
    completed: number;
    failed: number;
    interrupted: number;
    total: number;
  };
  integrations: WorkspaceIntegration[];
  monitoringPaused: boolean;
}

// ---------------------------------------------------------------------------
// Mascots
// ---------------------------------------------------------------------------

export type MascotId = "robot" | "cat" | "fox" | "jaguar" | "alien" | "minimal" | "humanoid" | "abstract";

export type MascotState = "idle" | "working" | "thinking" | "running" | "waiting" | "celebrating" | "error" | "sleeping";

export interface MascotSettings {
  enabled: boolean;
  primary: MascotId;
  size: "sm" | "md" | "lg";
  animations: boolean;
  floating: boolean;
  position: { x: number; y: number };
  opacity: number;
  hidden: boolean;
  /** Mascot assigned to a specific agent role. Keys are role slugs. */
  roleAssignments: Record<string, MascotId>;
  randomizeAmongFavorites: boolean;
  favorites: MascotId[];
}
