import type {
  AppSettings,
  DeepPartial,
  GenericAdapterConfig,
  LimitType,
  LimitUnit,
  ManualLimit,
  MascotId,
  MascotSettings,
  CredentialImportSettings,
} from "../../shared/types";
import { DEFAULT_THRESHOLDS } from "../../shared/quota";
import type { AppDatabase } from "../lib/database";
import { assertSafeUrl } from "../lib/http";

const SETTINGS_KEY = "app-settings";

export const DEFAULT_CREDENTIAL_SETTINGS: CredentialImportSettings = {
  autoImport: false,
  notifyOnNew: true,
  notifyDismissed: false,
  scanIntervalMs: 120_000,
  onboardingCompletedAt: null,
};

export const MASCOT_IDS: MascotId[] = ["robot", "cat", "fox", "jaguar", "alien", "minimal", "humanoid", "abstract"];

export const DEFAULT_MASCOT_SETTINGS: MascotSettings = {
  enabled: true,
  primary: "robot",
  size: "md",
  animations: true,
  floating: false,
  position: { x: 32, y: 32 },
  opacity: 100,
  hidden: false,
  roleAssignments: {},
  randomizeAmongFavorites: false,
  favorites: ["robot", "cat", "fox"],
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  timezone: "America/Sao_Paulo",
  opencode: {
    mode: "auto",
    manualURL: "",
    autoDiscover: true,
    pollIntervalMs: 30_000,
    captureEvents: true,
  },
  sync: {
    openRouterMs: 60_000,
    tokenHarborMs: 60_000,
    genericMs: 60_000,
    usageRescanMs: 30_000,
    staleAfterMs: 180_000,
  },
  alerts: {
    enabled: true,
    thresholds: [...DEFAULT_THRESHOLDS],
    native: true,
    providerDisconnect: true,
    syncFailure: true,
    quotaReset: true,
    limitChange: true,
  },
  startup: {
    launchAtLogin: false,
    minimizeToTray: false,
    startMonitoring: true,
  },
  privacy: {
    storeSessionIDs: true,
    retentionDays: 365,
    telemetryEnabled: false,
  },
  monitoringDisabled: [],
  manualLimits: [],
  genericAdapters: [],
  credentials: DEFAULT_CREDENTIAL_SETTINGS,
  mascots: DEFAULT_MASCOT_SETTINGS,
};

const LIMIT_TYPES: LimitType[] = [
  "RPM",
  "RPH",
  "RPD",
  "TPM",
  "TPD",
  "ITPM",
  "OTPM",
  "ASH",
  "ASD",
  "WEEKLY",
  "MONTHLY",
  "CREDITS",
  "PLAN",
  "SHARED",
  "CUSTOM",
];
const LIMIT_UNITS: LimitUnit[] = ["requests", "tokens", "usd", "percent", "count"];
const RESET_PERIODS: ManualLimit["period"][] = ["minute", "hour", "day", "week", "month"];

export class SettingsService {
  private current: AppSettings;

  constructor(private readonly db: AppDatabase) {
    this.current = this.normalize(deepMerge(DEFAULT_SETTINGS, db.getSettingRow<DeepPartial<AppSettings>>(SETTINGS_KEY, {})));
  }

  get(): AppSettings {
    return structuredClone(this.current);
  }

  update(patch: DeepPartial<AppSettings>): AppSettings {
    const merged = deepMerge(this.current, patch);
    this.current = this.normalize(merged);
    this.db.setSettingRow(SETTINGS_KEY, this.current);
    return this.get();
  }

  private normalize(input: AppSettings): AppSettings {
    const settings: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...input,
      theme: "dark",
      timezone: validTimezone(input.timezone) ? input.timezone : DEFAULT_SETTINGS.timezone,
      opencode: {
        ...DEFAULT_SETTINGS.opencode,
        ...input.opencode,
        mode: input.opencode?.mode === "manual" ? "manual" : "auto",
        manualURL: typeof input.opencode?.manualURL === "string" ? input.opencode.manualURL.trim().slice(0, 500) : "",
        autoDiscover: input.opencode?.autoDiscover !== false,
        pollIntervalMs: clampInt(input.opencode?.pollIntervalMs, 10_000, 300_000, DEFAULT_SETTINGS.opencode.pollIntervalMs),
        captureEvents: input.opencode?.captureEvents !== false,
      },
      sync: {
        ...DEFAULT_SETTINGS.sync,
        ...input.sync,
        openRouterMs: clampInt(input.sync?.openRouterMs, 30_000, 900_000, DEFAULT_SETTINGS.sync.openRouterMs),
        tokenHarborMs: clampInt(input.sync?.tokenHarborMs, 30_000, 900_000, DEFAULT_SETTINGS.sync.tokenHarborMs),
        genericMs: clampInt(input.sync?.genericMs, 30_000, 900_000, DEFAULT_SETTINGS.sync.genericMs),
        usageRescanMs: clampInt(input.sync?.usageRescanMs, 10_000, 600_000, DEFAULT_SETTINGS.sync.usageRescanMs),
        staleAfterMs: clampInt(input.sync?.staleAfterMs, 60_000, 86_400_000, DEFAULT_SETTINGS.sync.staleAfterMs),
      },
      alerts: {
        ...DEFAULT_SETTINGS.alerts,
        ...input.alerts,
        enabled: input.alerts?.enabled !== false,
        native: input.alerts?.native !== false,
        providerDisconnect: input.alerts?.providerDisconnect !== false,
        syncFailure: input.alerts?.syncFailure !== false,
        quotaReset: input.alerts?.quotaReset !== false,
        limitChange: input.alerts?.limitChange !== false,
        thresholds: normalizeThresholds(input.alerts?.thresholds),
      },
      startup: {
        ...DEFAULT_SETTINGS.startup,
        ...input.startup,
        launchAtLogin: input.startup?.launchAtLogin === true,
        minimizeToTray: input.startup?.minimizeToTray === true,
        startMonitoring: input.startup?.startMonitoring !== false,
      },
      privacy: {
        ...DEFAULT_SETTINGS.privacy,
        ...input.privacy,
        storeSessionIDs: input.privacy?.storeSessionIDs !== false,
        retentionDays: clampInt(input.privacy?.retentionDays, 7, 3650, DEFAULT_SETTINGS.privacy.retentionDays),
        telemetryEnabled: false,
      },
      monitoringDisabled: Array.isArray(input.monitoringDisabled)
        ? [...new Set(input.monitoringDisabled.filter((id): id is string => typeof id === "string" && Boolean(id)))]
        : [],
      manualLimits: normalizeManualLimits(input.manualLimits),
      genericAdapters: normalizeGenericAdapters(input.genericAdapters),
      credentials: normalizeCredentialSettings(input.credentials),
      mascots: normalizeMascotSettings(input.mascots),
    };
    return settings;
  }
}

export function deepMerge<T>(base: T, patch: DeepPartial<T> | undefined): T {
  if (patch === undefined || patch === null) return structuredClone(base);
  if (Array.isArray(base) || Array.isArray(patch)) return (patch as T) ?? structuredClone(base);
  if (typeof base !== "object" || base === null) return (patch as T) ?? base;
  const result: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    if (value === undefined) continue;
    if (key === "__proto__" || key === "prototype" || key === "constructor") continue;
    const existing = (base as Record<string, unknown>)[key];
    if (existing && typeof existing === "object" && !Array.isArray(existing) && value && typeof value === "object" && !Array.isArray(value)) {
      result[key] = deepMerge(existing, value as DeepPartial<typeof existing>);
    } else {
      result[key] = value;
    }
  }
  return result as T;
}

function validTimezone(timezone: unknown): timezone is string {
  if (typeof timezone !== "string" || !timezone.trim()) return false;
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function normalizeThresholds(input: unknown): number[] {
  if (!Array.isArray(input)) return [...DEFAULT_THRESHOLDS];
  const values = [...new Set(input.map((value) => Number(value)).filter((value) => Number.isFinite(value) && value > 0 && value <= 100))].sort((a, b) => a - b);
  return values.length ? values : [...DEFAULT_THRESHOLDS];
}

function normalizeManualLimits(input: unknown): ManualLimit[] {
  if (!Array.isArray(input)) return [];
  const now = new Date().toISOString();
  return input.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<ManualLimit>;
    if (!item.providerID || typeof item.providerID !== "string") return [];
    if (!item.total || !Number.isFinite(Number(item.total)) || Number(item.total) <= 0) return [];
    const type = LIMIT_TYPES.includes(item.type as LimitType) ? (item.type as LimitType) : "CUSTOM";
    const unit = LIMIT_UNITS.includes(item.unit as LimitUnit) ? (item.unit as LimitUnit) : inferUnit(type);
    const period = RESET_PERIODS.includes(item.period as ManualLimit["period"]) ? (item.period as ManualLimit["period"]) : "day";
    return [
      {
        id: typeof item.id === "string" && item.id ? item.id : `ml_${Math.random().toString(36).slice(2, 12)}`,
        providerID: item.providerID.slice(0, 80),
        providerName: typeof item.providerName === "string" && item.providerName ? item.providerName.slice(0, 120) : item.providerID,
        modelID: typeof item.modelID === "string" && item.modelID ? item.modelID.slice(0, 200) : undefined,
        project: typeof item.project === "string" && item.project ? item.project.slice(0, 120) : undefined,
        type,
        unit,
        total: Number(item.total),
        period,
        timezone: validTimezone(item.timezone) ? item.timezone : DEFAULT_SETTINGS.timezone,
        resetAt: typeof item.resetAt === "string" && Number.isFinite(Date.parse(item.resetAt)) ? new Date(item.resetAt).toISOString() : undefined,
        notes: typeof item.notes === "string" ? item.notes.slice(0, 500) : undefined,
        createdAt: typeof item.createdAt === "string" ? item.createdAt : now,
        updatedAt: now,
      },
    ];
  });
}

function inferUnit(type: LimitType): LimitUnit {
  if (type === "CREDITS") return "usd";
  if (type === "TPM" || type === "TPD" || type === "ITPM" || type === "OTPM") return "tokens";
  if (type === "SHARED" || type === "PLAN") return "percent";
  return "requests";
}

function normalizeGenericAdapters(input: unknown): GenericAdapterConfig[] {
  if (!Array.isArray(input)) return [];
  const now = new Date().toISOString();
  return input.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<GenericAdapterConfig>;
    if (!item.providerID || typeof item.providerID !== "string") return [];
    if (!item.endpoint || typeof item.endpoint !== "string") return [];
    try {
      assertSafeUrl(item.endpoint, false);
    } catch {
      return [];
    }
    const type = LIMIT_TYPES.includes(item.limitType as LimitType) ? (item.limitType as LimitType) : "CUSTOM";
    const paths = item.paths ?? { used: "" };
    if (!paths.used || typeof paths.used !== "string") return [];
    return [
      {
        id: typeof item.id === "string" && item.id ? item.id : `ga_${Math.random().toString(36).slice(2, 12)}`,
        providerID: item.providerID.slice(0, 80),
        providerName: typeof item.providerName === "string" && item.providerName ? item.providerName.slice(0, 120) : item.providerID,
        enabled: item.enabled !== false,
        endpoint: item.endpoint,
        method: item.method === "POST" ? "POST" : "GET",
        authType: item.authType === "header" ? "header" : item.authType === "none" ? "none" : "bearer",
        authHeader: typeof item.authHeader === "string" ? item.authHeader.slice(0, 100) : undefined,
        headers: normalizeHeaders(item.headers),
        body: typeof item.body === "string" ? item.body.slice(0, 4000) : undefined,
        limitType: type,
        unit: LIMIT_UNITS.includes(item.unit as LimitUnit) ? (item.unit as LimitUnit) : inferUnit(type),
        scope: item.scope === "model" ? "model" : item.scope === "shared" ? "shared" : "provider",
        label: typeof item.label === "string" && item.label ? item.label.slice(0, 120) : "Cota personalizada",
        paths: {
          used: paths.used.slice(0, 200),
          total: typeof paths.total === "string" ? paths.total.slice(0, 200) : undefined,
          remaining: typeof paths.remaining === "string" ? paths.remaining.slice(0, 200) : undefined,
          resetAt: typeof paths.resetAt === "string" ? paths.resetAt.slice(0, 200) : undefined,
          periodStart: typeof paths.periodStart === "string" ? paths.periodStart.slice(0, 200) : undefined,
          periodEnd: typeof paths.periodEnd === "string" ? paths.periodEnd.slice(0, 200) : undefined,
          accountLabel: typeof paths.accountLabel === "string" ? paths.accountLabel.slice(0, 200) : undefined,
        },
        resetRule: item.resetRule === "daily" || item.resetRule === "weekly" || item.resetRule === "monthly" || item.resetRule === "rolling" ? item.resetRule : "api",
        resetTimezone: validTimezone(item.resetTimezone) ? item.resetTimezone : DEFAULT_SETTINGS.timezone,
        refreshMs: clampInt(item.refreshMs, 30_000, 900_000, 60_000),
        shared: item.shared === true,
        officialPanelURL: typeof item.officialPanelURL === "string" ? safePanelURL(item.officialPanelURL) : undefined,
        reliability: item.reliability === "official" || item.reliability === "header" ? item.reliability : "manual",
        createdAt: typeof item.createdAt === "string" ? item.createdAt : now,
        updatedAt: now,
      },
    ];
  });
}

function normalizeHeaders(input: unknown): Record<string, string> | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (typeof key !== "string" || !/^[A-Za-z0-9-]{1,80}$/.test(key)) continue;
    if (typeof value !== "string") continue;
    if (/authorization|api[-_]?key|token|secret|cookie/i.test(key) || /bearer\s|basic\s/i.test(value)) continue;
    out[key] = value.slice(0, 300);
  }
  return Object.keys(out).length ? out : undefined;
}

function safePanelURL(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function normalizeCredentialSettings(input: Partial<CredentialImportSettings> | undefined): CredentialImportSettings {
  const source = input ?? {};
  const completedAt =
    typeof source.onboardingCompletedAt === "string" && Number.isFinite(Date.parse(source.onboardingCompletedAt))
      ? new Date(source.onboardingCompletedAt).toISOString()
      : null;
  return {
    autoImport: source.autoImport === true,
    notifyOnNew: source.notifyOnNew !== false,
    notifyDismissed: source.notifyDismissed === true,
    scanIntervalMs: clampInt(source.scanIntervalMs, 30_000, 3_600_000, DEFAULT_CREDENTIAL_SETTINGS.scanIntervalMs),
    onboardingCompletedAt: completedAt,
  };
}

function isMascotId(value: unknown): value is MascotId {
  return typeof value === "string" && (MASCOT_IDS as string[]).includes(value);
}

function normalizeMascotSettings(input: Partial<MascotSettings> | undefined): MascotSettings {
  const source = input ?? {};
  const favorites = Array.isArray(source.favorites)
    ? [...new Set(source.favorites.filter(isMascotId))]
    : [...DEFAULT_MASCOT_SETTINGS.favorites];
  const roleAssignments: Record<string, MascotId> = {};
  if (source.roleAssignments && typeof source.roleAssignments === "object" && !Array.isArray(source.roleAssignments)) {
    for (const [role, mascot] of Object.entries(source.roleAssignments)) {
      if (!/^[a-z0-9_-]{1,40}$/i.test(role)) continue;
      if (!isMascotId(mascot)) continue;
      roleAssignments[role] = mascot;
    }
  }
  const position = source.position && typeof source.position === "object" ? source.position : DEFAULT_MASCOT_SETTINGS.position;
  return {
    enabled: source.enabled !== false,
    primary: isMascotId(source.primary) ? source.primary : DEFAULT_MASCOT_SETTINGS.primary,
    size: source.size === "sm" || source.size === "lg" ? source.size : "md",
    animations: source.animations !== false,
    floating: source.floating === true,
    position: {
      x: clampInt(position?.x, 0, 4000, DEFAULT_MASCOT_SETTINGS.position.x),
      y: clampInt(position?.y, 0, 4000, DEFAULT_MASCOT_SETTINGS.position.y),
    },
    opacity: clampInt(source.opacity, 20, 100, 100),
    hidden: source.hidden === true,
    roleAssignments,
    randomizeAmongFavorites: source.randomizeAmongFavorites === true,
    favorites: favorites.length ? favorites : [...DEFAULT_MASCOT_SETTINGS.favorites],
  };
}
