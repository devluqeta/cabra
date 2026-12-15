import { BrowserWindow, dialog, ipcMain } from "electron";
import type {
  ActivityQuery,
  AppSettings,
  DeepPartial,
  GenericAdapterInput,
  HistoryQuery,
  ManualLimitInput,
  ModelListQuery,
  Period,
  UsageQuery,
} from "../shared/types";
import type { AppContext } from "./app-context";
import { safeErrorMessage } from "./lib/errors";

type Handler = (args: unknown[]) => unknown;

const PERIODS: Period[] = ["today", "24h", "7d", "30d", "month", "custom"];

export function registerIpc(context: AppContext, getWindow: () => BrowserWindow | null): () => void {
  const handlers = buildHandlers(context, getWindow);
  ipcMain.handle("occ:request", async (_event, method: unknown, args: unknown) => {
    if (typeof method !== "string" || !Object.prototype.hasOwnProperty.call(handlers, method)) {
      throw new Error("Operação não permitida.");
    }
    const list = Array.isArray(args) ? args : [];
    if (list.length > 8) throw new Error("Argumentos inválidos.");
    try {
      return await handlers[method](list);
    } catch (error) {
      throw new Error(safeErrorMessage(error));
    }
  });
  return () => {
    ipcMain.removeHandler("occ:request");
  };
}

function buildHandlers(context: AppContext, getWindow: () => BrowserWindow | null): Record<string, Handler> {
  return {
    bootstrap: () => context.getBootstrap(),
    dashboard: (args) => context.getDashboard(period(args[0], "today")),
    providers: () => context.listProviders(),
    provider: (args) => context.getProvider(text(args[0], "providerID", 80), period(args[1], "7d")),
    models: (args) => context.listModels(modelQuery(args[0])),
    model: (args) => context.getModel(text(args[0], "providerID", 80), text(args[1], "modelID", 300), period(args[2], "7d")),
    quotas: () => context.listQuotas(),
    usage: (args) => context.getUsage(usageQuery(args[0])),
    activity: (args) => context.listActivity(activityQuery(args[0])),
    alerts: () => context.listAlerts(),
    settings: () => context.getSettings(),
    "settings.update": (args) => context.updateSettings(plainObject(args[0]) as DeepPartial<AppSettings>),
    rediscover: () => context.rediscover(),
    "sync.now": () => context.syncNow(),
    "monitoring.pause": (args) => context.setMonitoringPaused(args[0] === true),
    "opencode.password": (args) => context.saveOpenCodePassword(text(args[0], "senha", 500)),
    "credential.test": (args) => context.testCredential(text(args[0], "providerID", 80)),
    "credential.opencode.list": () => context.listOpenCodeCredentials(),
    "credential.opencode.link": (args) =>
      context.linkOpenCodeCredential(text(args[0], "providerID", 80), text(args[1], "credentialID", 200)),
    "credential.save": (args) =>
      context.saveCredential(text(args[0], "providerID", 80), text(args[1], "credencial", 20_000), optionalText(args[2], 160)),
    "credential.remove": (args) => context.removeCredential(text(args[0], "providerID", 80)),
    "provider.monitoring": (args) => context.setProviderMonitoring(text(args[0], "providerID", 80), args[1] === true),
    "manual.save": (args) => context.saveManualLimit(manualLimit(args[0])),
    "manual.delete": (args) => context.deleteManualLimit(text(args[0], "id", 120)),
    "generic.save": (args) => context.saveGenericAdapter(genericAdapter(args[0])),
    "generic.delete": (args) => context.deleteGenericAdapter(text(args[0], "id", 120)),
    "generic.test": (args) => context.testGenericAdapter(genericAdapter(args[0])),
    "plugin.status": () => context.getPluginStatus(),
    "plugin.install": () => context.installPlugin(),
    "plugin.remove": () => context.removePlugin(),
    "alerts.read": (args) => context.markAlertsRead(optionalStringArray(args[0])),
    "alerts.clear": () => context.clearAlerts(),
    "history.export": (args) => exportHistory(context, getWindow(), historyQuery(args[0])),
    "history.clear": () => context.clearHistory(),
    diagnostics: () => context.getDiagnostics(),
    openExternal: (args) => context.openExternal(text(args[0], "URL", 2000)),
    quit: () => context.quitApp(),
    "onboarding.get": () => context.getOnboarding(),
    "onboarding.complete": (args) => context.completeOnboarding(args[0] === "import" ? "import" : "later"),
    "credentials.scan": () => context.scanCredentials(),
    "credentials.import": (args) => context.importCredentials(optionalStringArray(args[0])),
    "credentials.sync": () => context.syncFromOpenCode(),
    "credentials.check": () => context.checkNewCredentials(),
    "credentials.imported": () => context.listImportedCredentials(),
    "credentials.dismiss": (args) => context.dismissCredentialNotice(args[0] === true),
    workspace: () => context.getWorkspace(),
  };
}

async function exportHistory(context: AppContext, win: BrowserWindow | null, query: HistoryQuery) {
  const built = context.buildExport(query);
  const options = {
    title: "Exportar histórico",
    defaultPath: built.filename,
    filters:
      query.format === "json"
        ? [{ name: "JSON", extensions: ["json"] }]
        : [{ name: "CSV", extensions: ["csv"] }],
    properties: ["createDirectory", "showOverwriteConfirmation"] as Array<"createDirectory" | "showOverwriteConfirmation">,
  };
  const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
  if (result.canceled || !result.filePath) {
    return { ok: false, canceled: true, message: "Exportação cancelada." };
  }
  return context.exportHistory(query, result.filePath);
}

function period(value: unknown, fallback: Period): Period {
  return typeof value === "string" && (PERIODS as string[]).includes(value) ? (value as Period) : fallback;
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} inválido.`);
  if (value.length > max) throw new Error(`${field} grande demais.`);
  return value;
}

function optionalText(value: unknown, max: number): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || value.length > max) return undefined;
  return value;
}

function optionalStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((item): item is string => typeof item === "string" && item.length < 120).slice(0, 500);
}

function plainObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Objeto inválido.");
  const json = JSON.stringify(value);
  if (json.length > 200_000) throw new Error("Configuração grande demais.");
  return JSON.parse(json) as Record<string, unknown>;
}

function modelQuery(value: unknown): ModelListQuery {
  const input = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    providerID: optionalText(input.providerID, 80),
    search: optionalText(input.search, 120),
    includeObserved: input.includeObserved !== false,
    limit: typeof input.limit === "number" && Number.isFinite(input.limit) ? Math.max(1, Math.min(2000, Math.round(input.limit))) : 500,
    sort: input.sort === "requests" || input.sort === "name" || input.sort === "recent" ? input.sort : "tokens",
  };
}

function usageQuery(value: unknown): UsageQuery {
  const input = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const groupBy = input.groupBy === "model" || input.groupBy === "day" || input.groupBy === "hour" ? input.groupBy : "provider";
  return {
    period: period(input.period, "7d"),
    from: optionalIso(input.from),
    to: optionalIso(input.to),
    providerID: optionalText(input.providerID, 80),
    modelID: optionalText(input.modelID, 300),
    groupBy,
  };
}

function activityQuery(value: unknown): ActivityQuery {
  const input = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const kinds = ["usage", "model.selected", "session", "quota.refresh", "quota.reset", "quota.alert", "connection", "error", "plugin", "credential", "limit.change", "sync", "provider"];
  const severities = ["info", "success", "warning", "error"];
  return {
    limit: typeof input.limit === "number" && Number.isFinite(input.limit) ? Math.max(1, Math.min(1000, Math.round(input.limit))) : 200,
    providerID: optionalText(input.providerID, 80),
    modelID: optionalText(input.modelID, 300),
    kind: typeof input.kind === "string" && kinds.includes(input.kind) ? (input.kind as ActivityQuery["kind"]) : undefined,
    severity: typeof input.severity === "string" && severities.includes(input.severity) ? (input.severity as ActivityQuery["severity"]) : undefined,
    from: optionalIso(input.from),
    to: optionalIso(input.to),
    sessionID: optionalText(input.sessionID, 120),
  };
}

function historyQuery(value: unknown): HistoryQuery {
  const input = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    format: input.format === "json" ? "json" : "csv",
    period: period(input.period, "7d"),
    from: optionalIso(input.from),
    to: optionalIso(input.to),
    providerID: optionalText(input.providerID, 80),
    modelID: optionalText(input.modelID, 300),
  };
}

function manualLimit(value: unknown): ManualLimitInput {
  const input = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const types = ["RPM", "RPH", "RPD", "TPM", "TPD", "ITPM", "OTPM", "ASH", "ASD", "WEEKLY", "MONTHLY", "CREDITS", "PLAN", "SHARED", "CUSTOM"];
  const units = ["requests", "tokens", "usd", "percent", "count"];
  const periods = ["minute", "hour", "day", "week", "month"];
  return {
    id: optionalText(input.id, 120),
    providerID: text(input.providerID, "providerID", 80),
    providerName: optionalText(input.providerName, 160),
    modelID: optionalText(input.modelID, 300),
    project: optionalText(input.project, 120),
    type: (types.includes(String(input.type)) ? input.type : "CUSTOM") as ManualLimitInput["type"],
    unit: (units.includes(String(input.unit)) ? input.unit : "requests") as ManualLimitInput["unit"],
    total: Number(input.total),
    period: (periods.includes(String(input.period)) ? input.period : "day") as ManualLimitInput["period"],
    timezone: optionalText(input.timezone, 80) ?? "America/Sao_Paulo",
    resetAt: optionalIso(input.resetAt),
    notes: optionalText(input.notes, 500),
  };
}

function genericAdapter(value: unknown): GenericAdapterInput {
  const input = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const paths = input.paths && typeof input.paths === "object" && !Array.isArray(input.paths) ? (input.paths as Record<string, unknown>) : {};
  const types = ["RPM", "RPH", "RPD", "TPM", "TPD", "ITPM", "OTPM", "ASH", "ASD", "WEEKLY", "MONTHLY", "CREDITS", "PLAN", "SHARED", "CUSTOM"];
  const units = ["requests", "tokens", "usd", "percent", "count"];
  const headers = input.headers && typeof input.headers === "object" && !Array.isArray(input.headers) ? (input.headers as Record<string, unknown>) : {};
  const safeHeaders: Record<string, string> = {};
  for (const [key, headerValue] of Object.entries(headers)) {
    if (!/^[A-Za-z0-9-]{1,80}$/.test(key) || typeof headerValue !== "string") continue;
    if (/authorization|api[-_]?key|token|secret|cookie/i.test(key)) continue;
    safeHeaders[key] = headerValue.slice(0, 300);
  }
  return {
    id: optionalText(input.id, 120),
    providerID: text(input.providerID, "providerID", 80),
    providerName: optionalText(input.providerName, 160) ?? text(input.providerID, "providerID", 80),
    enabled: input.enabled !== false,
    endpoint: text(input.endpoint, "endpoint", 2000),
    method: input.method === "POST" ? "POST" : "GET",
    authType: input.authType === "header" ? "header" : input.authType === "none" ? "none" : "bearer",
    authHeader: optionalText(input.authHeader, 100),
    headers: Object.keys(safeHeaders).length ? safeHeaders : undefined,
    body: optionalText(input.body, 4000),
    limitType: (types.includes(String(input.limitType)) ? input.limitType : "CUSTOM") as GenericAdapterInput["limitType"],
    unit: (units.includes(String(input.unit)) ? input.unit : "requests") as GenericAdapterInput["unit"],
    scope: input.scope === "model" ? "model" : input.scope === "shared" ? "shared" : "provider",
    label: optionalText(input.label, 120) ?? "Cota personalizada",
    paths: {
      used: typeof paths.used === "string" ? paths.used.slice(0, 200) : "",
      total: optionalText(paths.total, 200),
      remaining: optionalText(paths.remaining, 200),
      resetAt: optionalText(paths.resetAt, 200),
      periodStart: optionalText(paths.periodStart, 200),
      periodEnd: optionalText(paths.periodEnd, 200),
      accountLabel: optionalText(paths.accountLabel, 200),
    },
    resetRule:
      input.resetRule === "daily" || input.resetRule === "weekly" || input.resetRule === "monthly" || input.resetRule === "rolling"
        ? input.resetRule
        : "api",
    resetTimezone: optionalText(input.resetTimezone, 80) ?? "America/Sao_Paulo",
    refreshMs: typeof input.refreshMs === "number" && Number.isFinite(input.refreshMs) ? Math.max(30_000, Math.min(900_000, Math.round(input.refreshMs))) : 60_000,
    shared: input.shared === true,
    officialPanelURL: optionalHttps(input.officialPanelURL),
    reliability: input.reliability === "official" || input.reliability === "header" ? input.reliability : "manual",
    key: optionalText(input.key, 20_000),
  };
}

function optionalIso(value: unknown): string | undefined {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return undefined;
  return new Date(value).toISOString();
}

function optionalHttps(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}
