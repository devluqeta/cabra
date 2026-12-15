import type {
  AccountFact,
  ActiveSessionInfo,
  ActivityEvent,
  ActivityQuery,
  AlertRecord,
  AppSettings,
  ConnectionStatus,
  DashboardData,
  ModelDetail,
  ModelListQuery,
  ModelSummary,
  ObservedMessage,
  Period,
  ProviderDetail,
  ProviderSummary,
  QuotaLimit,
  QuotaState,
  Reliability,
  SessionUsage,
  UsageQuery,
  UsageQueryResult,
  UsageSeriesPoint,
  UsageTotals,
} from "../../shared/types";
import {
  bucketUsage,
  computePercent,
  EMPTY_USAGE,
  enumerateBuckets,
  getPeriodRange,
  isQuotaStale,
  latestIso,
} from "../../shared/quota";
import type { AggregatedModelRow, AggregatedProviderRow, AppDatabase, UsageAggregate, UsagePointRow } from "../lib/database";
import type { SettingsService } from "./settings";
import type { CatalogService } from "./catalog";
import type { QuotaService } from "./quota-service";
import { evaluateManualLimits } from "./manual-limits";
import type { AdapterRegistry } from "./adapters/registry";
import type { CredentialVault } from "./vault";

export interface UsageServiceDeps {
  db: AppDatabase;
  settings: SettingsService;
  catalog: CatalogService;
  quota: QuotaService;
  vault: CredentialVault;
  registry: AdapterRegistry;
  getConnection: () => ConnectionStatus;
  getActiveSessions: () => ActiveSessionInfo[];
}

export interface ProviderBuildContext {
  now: Date;
  settings: AppSettings;
  connection: ConnectionStatus;
  observedProviders: Set<string>;
  observedModels: Set<string>;
  modelCounts: Map<string, number>;
  allTimeByProvider: Map<string, UsageTotals>;
  todayByProvider: Map<string, UsageTotals>;
  allTimeByModel: Map<string, UsageTotals>;
  todayByModel: Map<string, UsageTotals>;
  manualLimitsByProvider: Map<string, QuotaLimit[]>;
  activeSessions: ActiveSessionInfo[];
}

const MODEL_KEY_SEPARATOR = "\u0000";

export function totalsFromAggregate(row: UsageAggregate | AggregatedProviderRow | null | undefined): UsageTotals {
  if (!row) return { ...EMPTY_USAGE };
  return {
    requests: row.requests ?? 0,
    inputTokens: "inputTokens" in row ? row.inputTokens : row.input_tokens,
    outputTokens: "outputTokens" in row ? row.outputTokens : row.output_tokens,
    reasoningTokens: "reasoningTokens" in row ? row.reasoningTokens : row.reasoning_tokens,
    cacheReadTokens: "cacheReadTokens" in row ? row.cacheReadTokens : row.cache_read_tokens,
    cacheWriteTokens: "cacheWriteTokens" in row ? row.cacheWriteTokens : row.cache_write_tokens,
    totalTokens: "totalTokens" in row ? row.totalTokens : row.total_tokens,
    costUsd: "costUsd" in row ? row.costUsd : row.cost_usd,
    lastUsedAt: "lastUsedAt" in row ? row.lastUsedAt : row.last_used_at,
  };
}

export class UsageService {
  constructor(private readonly deps: UsageServiceDeps) {}

  private timezone(): string {
    return this.deps.settings.get().timezone;
  }

  private queryContext(period: Period, now = new Date(), customFrom?: string, customTo?: string): ProviderBuildContext {
    const settings = this.deps.settings.get();
    const connection = this.deps.getConnection();
    const startOfToday = getPeriodRange("today", settings.timezone, now).from.toISOString();
    const endOfToday = now.toISOString();
    const allTimeByProvider = new Map<string, UsageTotals>();
    const todayByProvider = new Map<string, UsageTotals>();
    const allTimeByModel = new Map<string, UsageTotals>();
    const todayByModel = new Map<string, UsageTotals>();
    for (const row of this.deps.db.getUsageByProvider("0000-01-01T00:00:00.000Z", endOfToday)) {
      allTimeByProvider.set(row.provider_id, totalsFromAggregate(row));
    }
    for (const row of this.deps.db.getUsageByProvider(startOfToday, endOfToday)) {
      todayByProvider.set(row.provider_id, totalsFromAggregate(row));
    }
    for (const row of this.deps.db.getUsageByModel("0000-01-01T00:00:00.000Z", endOfToday)) {
      allTimeByModel.set(modelKey(row.provider_id, row.model_id), totalsFromAggregate(row));
    }
    for (const row of this.deps.db.getUsageByModel(startOfToday, endOfToday)) {
      todayByModel.set(modelKey(row.provider_id, row.model_id), totalsFromAggregate(row));
    }
    const observedProviders = new Set(this.deps.db.getObservedProviders().map((row) => row.provider_id));
    const observedModels = new Set(this.deps.db.getObservedModels().map((row) => modelKey(row.provider_id, row.model_id)));
    const modelCounts = new Map<string, number>();
    for (const row of this.deps.db.getObservedModels()) {
      modelCounts.set(row.provider_id, (modelCounts.get(row.provider_id) ?? 0) + 1);
    }
    const manualLimitsByProvider = new Map<string, QuotaLimit[]>();
    for (const limit of settings.manualLimits) {
      if (!manualLimitsByProvider.has(limit.providerID)) {
        manualLimitsByProvider.set(limit.providerID, evaluateManualLimits(this.deps.db, settings, limit.providerID, now));
      }
    }
    return {
      now,
      settings,
      connection,
      observedProviders,
      observedModels,
      modelCounts,
      allTimeByProvider,
      todayByProvider,
      allTimeByModel,
      todayByModel,
      manualLimitsByProvider,
      activeSessions: this.deps.getActiveSessions(),
    };
  }

  listProviderIDs(): string[] {
    const settings = this.deps.settings.get();
    const ids = new Set<string>();
    for (const id of ["openrouter", "tokenharbor", "groq", "google", "opencode"]) ids.add(id);
    for (const provider of this.deps.catalog.listProvidersForSelection()) ids.add(provider.id);
    for (const config of settings.genericAdapters) ids.add(config.providerID);
    for (const row of this.deps.db.getObservedProviders()) ids.add(row.provider_id);
    for (const limit of settings.manualLimits) ids.add(limit.providerID);
    return [...ids].sort((a, b) => this.deps.catalog.getProviderName(a).localeCompare(this.deps.catalog.getProviderName(b), "pt-BR"));
  }

  buildProviderSummaries(context?: ProviderBuildContext, period?: Period): ProviderSummary[] {
    const ctx = context ?? this.queryContext("30d");
    const ids = this.listProviderIDs();
    return ids.map((id) => this.buildProviderSummary(id, ctx, period));
  }

  buildProviderSummary(providerID: string, ctx: ProviderBuildContext, period?: Period): ProviderSummary {
    const { db, vault, quota, catalog, settings } = this.deps;
    const settingsValue = ctx.settings;
    const catalogProvider = catalog.getProvider(providerID);
    const adapter = this.deps.registry.resolve(providerID, settingsValue);
    const quotaState = quota.getState(providerID);
    const manual = ctx.manualLimitsByProvider.get(providerID) ?? [];
    const limits = dedupeLimits([...(quotaState?.limits ?? []), ...manual]);
    const usage = ctx.allTimeByProvider.get(providerID) ?? { ...EMPTY_USAGE };
    const usageToday = ctx.todayByProvider.get(providerID) ?? { ...EMPTY_USAGE };
    const monitoringDisabled = settingsValue.monitoringDisabled.includes(providerID) || catalogProvider?.activation === "disabled";
    const credentialMeta = vault.metadata(providerID);
    const hasUsage = ctx.observedProviders.has(providerID) || usage.requests > 0;
    let connection: ProviderSummary["connection"] = "detected";
    if (monitoringDisabled) connection = "disabled";
    else if (providerID === "opencode") connection = ctx.connection.state === "connected" ? "connected" : "detected";
    else if (quotaState?.observedAt) connection = "connected";
    else if (hasUsage) connection = "observed";
    const modelCount = catalog.listModels(providerID).length;
    const lastSyncAt = quotaState?.observedAt ?? null;
    const staleAfterMs = settingsValue.sync.staleAfterMs;
    const credentialValid = quotaState?.credentialValid ?? null;
    const credential = {
      linked: Boolean(credentialMeta),
      source: credentialMeta?.source ?? ("none" as const),
      label: credentialMeta?.label,
      masked: credentialMeta?.masked,
      valid: credentialValid,
    };
    const quotaStale = Boolean(lastSyncAt && isQuotaStale(lastSyncAt, ctx.now, staleAfterMs));
    const reliability: Reliability = limits.length ? providerReliability(limits, quotaState?.reliability) : "unavailable";
    return {
      id: providerID,
      name: catalog.getProviderName(providerID),
      integrationID: catalogProvider?.integrationID,
      package: catalogProvider?.package,
      baseURL: catalogProvider?.baseURL,
      activation: catalogProvider?.activation ?? "observed",
      connection,
      monitoring: !monitoringDisabled,
      isLocal: providerID === "opencode" || isLocalURL(catalogProvider?.baseURL),
      observedOnly: adapter.id === "unsupported",
      adapterID: adapter.id,
      adapterName: adapter.name,
      officialPanelURL: adapter.officialPanelURL ?? this.genericPanel(providerID, settingsValue),
      modelCount,
      observedModelCount: ctx.modelCounts.get(providerID) ?? 0,
      usage,
      usageToday,
      reliability,
      quotaState: aggregateQuotaState(limits),
      limits,
      accountFacts: quotaState?.accountFacts ?? [],
      freeModelIDs: quotaState?.freeModelIDs ?? [],
      credential,
      lastSyncAt,
      lastUsedAt: latestIso(usage.lastUsedAt, usageToday.lastUsedAt),
      errors: db.listProviderErrors(providerID, 5),
      notes: quotaState?.notes ?? defaultNotes(adapter.id, credential.linked),
      sharedQuota: limits.some((limit) => limit.shared),
      quotaStale,
      credentialMissing: Boolean(quotaState?.credentialMissing),
    };
  }

  listModels(query: ModelListQuery = {}, context?: ProviderBuildContext): ModelSummary[] {
    const ctx = context ?? this.queryContext("30d");
    const summaries = this.buildProviderSummaries(ctx);
    const byProvider = new Map(summaries.map((provider) => [provider.id, provider]));
    const rows: ModelSummary[] = [];
    const seen = new Set<string>();
    const providerIDs = query.providerID ? [query.providerID] : this.listProviderIDs();
    for (const providerID of providerIDs) {
      const provider = byProvider.get(providerID) ?? this.buildProviderSummary(providerID, ctx);
      const activeCounts = new Map<string, number>();
      for (const session of ctx.activeSessions) {
        if (session.providerID === providerID) activeCounts.set(session.modelID, (activeCounts.get(session.modelID) ?? 0) + 1);
      }
      for (const model of this.deps.catalog.listModels(providerID)) {
        const key = modelKey(providerID, model.modelID);
        seen.add(key);
        rows.push(this.buildModelSummary(provider, ctx, model.modelID, model.name, model.status, true, false, activeCounts.get(model.modelID) ?? 0));
      }
      if (query.includeObserved !== false) {
        for (const observed of this.deps.db.getObservedModels(providerID)) {
          const key = modelKey(providerID, observed.model_id);
          if (seen.has(key)) continue;
          seen.add(key);
          rows.push(
            this.buildModelSummary(
              provider,
              ctx,
              observed.model_id,
              observed.model_id,
              "observed",
              false,
              true,
              activeCounts.get(observed.model_id) ?? 0,
            ),
          );
        }
      }
    }
    const search = (query.search ?? "").trim().toLowerCase();
    const filtered = search
      ? rows.filter(
          (model) =>
            model.name.toLowerCase().includes(search) ||
            model.modelID.toLowerCase().includes(search) ||
            model.providerName.toLowerCase().includes(search),
        )
      : rows;
    const sorted = [...filtered].sort((a, b) => {
      switch (query.sort) {
        case "requests":
          return b.usage.requests - a.usage.requests || a.name.localeCompare(b.name, "pt-BR");
        case "name":
          return a.name.localeCompare(b.name, "pt-BR");
        case "recent":
          return (Date.parse(b.lastUsedAt ?? "0") || 0) - (Date.parse(a.lastUsedAt ?? "0") || 0) || a.name.localeCompare(b.name, "pt-BR");
        case "tokens":
        default:
          return b.usage.totalTokens - a.usage.totalTokens || a.name.localeCompare(b.name, "pt-BR");
      }
    });
    const limit = Math.max(1, Math.min(2000, query.limit ?? 500));
    return sorted.slice(0, limit);
  }

  buildModelSummary(
    provider: ProviderSummary,
    ctx: ProviderBuildContext,
    modelID: string,
    name: string,
    status: ModelSummary["status"],
    registered: boolean,
    observed: boolean,
    activeSessions: number,
  ): ModelSummary {
    const catalogModel = this.deps.catalog.getModel(provider.id, modelID);
    const key = modelKey(provider.id, modelID);
    const ownLimits = filterModelLimits(provider.limits, modelID);
    const manual = (ctx.manualLimitsByProvider.get(provider.id) ?? []).filter((limit) => limit.modelID === modelID);
    const quota = dedupeLimits([...ownLimits, ...manual]);
    const sharedQuota = provider.limits.some((limit) => limit.shared);
    const freeTier = provider.freeModelIDs.includes(modelID);
    return {
      key,
      providerID: provider.id,
      providerName: provider.name,
      modelID,
      name: name || modelID,
      enabled: catalogModel?.enabled ?? true,
      registered,
      observed,
      freeTier,
      status,
      costInputPerMillion: catalogModel?.costInput,
      costOutputPerMillion: catalogModel?.costOutput,
      contextLimit: catalogModel?.contextLimit,
      outputLimit: catalogModel?.outputLimit,
      usage: ctx.allTimeByModel.get(key) ?? { ...EMPTY_USAGE },
      usageToday: ctx.todayByModel.get(key) ?? { ...EMPTY_USAGE },
      lastUsedAt: latestIso(ctx.allTimeByModel.get(key)?.lastUsedAt, ctx.todayByModel.get(key)?.lastUsedAt),
      quota,
      quotaState: quota.length ? aggregateQuotaState(quota) : provider.quotaState,
      sharedQuota,
      activeSessions,
    };
  }

  getProviderDetail(providerID: string, period: Period = "7d"): ProviderDetail | null {
    const ctx = this.queryContext(period);
    const summary = this.buildProviderSummary(providerID, ctx, period);
    const range = getPeriodRange(period, this.timezone(), ctx.now);
    const points = this.deps.db.getUsagePoints(range.from.toISOString(), range.to.toISOString(), providerID);
    const buckets = enumerateBuckets(range.from, range.to, range.granularity, this.timezone());
    const series = bucketUsage(
      points.map((point) => ({ at: Date.parse(point.created_at), usage: totalsFromPoint(point) })),
      buckets,
    );
    const config = ctx.settings.genericAdapters.find((item) => item.providerID === providerID);
    return {
      ...summary,
      models: this.listModels({ providerID, limit: 1000 }, ctx).filter((model) => model.usage.requests > 0 || model.registered),
      series,
      activity: this.deps.db.listActivity({ providerID, limit: 30 }),
      manualLimits: ctx.settings.manualLimits.filter((limit) => limit.providerID === providerID),
      genericConfig: config,
      activeSessions: ctx.activeSessions.filter((session) => session.providerID === providerID),
    };
  }

  getModelDetail(providerID: string, modelID: string, period: Period = "7d"): ModelDetail | null {
    const ctx = this.queryContext(period);
    const provider = this.buildProviderSummary(providerID, ctx, period);
    const catalogModel = this.deps.catalog.getModel(providerID, modelID);
    const observed = this.deps.db.getObservedModels(providerID).some((row) => row.model_id === modelID);
    if (!catalogModel && !observed) return null;
    const active = ctx.activeSessions.filter((session) => session.providerID === providerID && session.modelID === modelID).length;
    const summary = this.buildModelSummary(
      provider,
      ctx,
      modelID,
      catalogModel?.name ?? modelID,
      catalogModel ? catalogModel.status : "observed",
      Boolean(catalogModel),
      observed,
      active,
    );
    const range = getPeriodRange(period, this.timezone(), ctx.now);
    const points = this.deps.db.getUsagePoints(range.from.toISOString(), range.to.toISOString(), providerID, modelID);
    const buckets = enumerateBuckets(range.from, range.to, range.granularity, this.timezone());
    const series = bucketUsage(
      points.map((point) => ({ at: Date.parse(point.created_at), usage: totalsFromPoint(point) })),
      buckets,
    );
    const sessions: SessionUsage[] = this.deps.db.getSessionsForModel(providerID, modelID, "1970-01-01T00:00:00.000Z", 50).map((row) => ({
      id: row.session_id,
      modelID,
      providerID,
      requests: row.requests,
      totalTokens: row.total_tokens,
      costUsd: row.cost_usd,
      firstUsedAt: row.first_used_at,
      lastUsedAt: row.last_used_at,
    }));
    return {
      ...summary,
      series,
      sessions,
      errors: this.deps.db.listProviderErrors(providerID, 8),
      provider,
    };
  }

  getUsage(query: UsageQuery): UsageQueryResult {
    const settings = this.deps.settings.get();
    const now = new Date();
    const range = getPeriodRange(query.period, settings.timezone, now, query.from, query.to);
    const fromISO = range.from.toISOString();
    const toISO = range.to.toISOString();
    const total = this.deps.db.getUsageAggregate(fromISO, toISO, query.providerID, query.modelID);
    const byProviderRows = this.deps.db.getUsageByProvider(fromISO, toISO);
    const byModelRows = this.deps.db.getUsageByModel(fromISO, toISO);
    const points = this.deps.db.getUsagePoints(fromISO, toISO, query.providerID, query.modelID);
    const buckets = enumerateBuckets(range.from, range.to, range.granularity, settings.timezone);
    const series = bucketUsage(
      points.map((point) => ({ at: Date.parse(point.created_at), usage: totalsFromPoint(point) })),
      buckets,
    );
    const providerNames = new Map<string, string>();
    for (const id of new Set([...byProviderRows.map((row) => row.provider_id), ...byModelRows.map((row) => row.provider_id)])) {
      providerNames.set(id, this.deps.catalog.getProviderName(id));
    }
    return {
      range: { from: fromISO, to: toISO, label: range.label, granularity: range.granularity },
      totals: totalsFromAggregate(total),
      series,
      byProvider: byProviderRows
        .filter((row) => (query.providerID ? row.provider_id === query.providerID : true))
        .map((row) => ({ id: row.provider_id, name: providerNames.get(row.provider_id) ?? row.provider_id, usage: totalsFromAggregate(row) })),
      byModel: byModelRows
        .filter((row) => (query.providerID ? row.provider_id === query.providerID : true))
        .filter((row) => (query.modelID ? row.model_id === query.modelID : true))
        .map((row) => ({
          key: modelKey(row.provider_id, row.model_id),
          providerID: row.provider_id,
          providerName: providerNames.get(row.provider_id) ?? row.provider_id,
          modelID: row.model_id,
          name: this.deps.catalog.getModelName(row.provider_id, row.model_id),
          usage: totalsFromAggregate(row),
        })),
      byDay: series,
    };
  }

  getUsageRange(query: UsageQuery): { fromISO: string; toISO: string } {
    const settings = this.deps.settings.get();
    const range = getPeriodRange(query.period, settings.timezone, new Date(), query.from, query.to);
    return { fromISO: range.from.toISOString(), toISO: range.to.toISOString() };
  }

  getDashboard(period: Period = "today"): DashboardData {
    const now = new Date();
    const settings = this.deps.settings.get();
    const ctx = this.queryContext(period, now);
    const providers = this.buildProviderSummaries(ctx, period);
    const range = getPeriodRange(period, settings.timezone, now);
    const points = this.deps.db.getUsagePoints(range.from.toISOString(), range.to.toISOString());
    const buckets = enumerateBuckets(range.from, range.to, range.granularity, settings.timezone);
    const series = bucketUsage(
      points.map((point) => ({ at: Date.parse(point.created_at), usage: totalsFromPoint(point) })),
      buckets,
    );
    const week = getPeriodRange("7d", settings.timezone, now);
    const weekPoints = this.deps.db.getUsagePoints(week.from.toISOString(), week.to.toISOString());
    const weekBuckets = enumerateBuckets(week.from, week.to, "day", settings.timezone);
    const series7d = bucketUsage(
      weekPoints.map((point) => ({ at: Date.parse(point.created_at), usage: totalsFromPoint(point) })),
      weekBuckets,
    );
    const usageToday = this.deps.db.getUsageAggregate(getPeriodRange("today", settings.timezone, now).from.toISOString(), now.toISOString());
    const usage7d = this.deps.db.getUsageAggregate(week.from.toISOString(), week.to.toISOString());
    const allLimits = dedupeLimits(providers.flatMap((provider) => provider.limits));
    const nearLimit = allLimits
      .filter((limit) => limit.state === "warning" || limit.state === "critical" || limit.state === "exhausted" || (limit.percentUsed ?? 0) >= 70)
      .sort((a, b) => (b.percentUsed ?? -1) - (a.percentUsed ?? -1))
      .slice(0, 8);
    const observedModels = this.deps.db.getObservedModels();
    const periodByModel = new Map(
      this.deps.db
        .getUsageByModel(range.from.toISOString(), range.to.toISOString())
        .map((row) => [modelKey(row.provider_id, row.model_id), totalsFromAggregate(row)]),
    );
    const topModels = this.listModels({ limit: 400, sort: "tokens", includeObserved: true }, ctx)
      .map((model) => ({ model, period: periodByModel.get(model.key) ?? { ...EMPTY_USAGE } }))
      .filter((entry) => entry.period.requests > 0)
      .sort((a, b) => b.period.totalTokens - a.period.totalTokens || b.period.requests - a.period.requests)
      .slice(0, 6)
      .map((entry) => entry.model);
    const active = ctx.activeSessions[0] ?? null;
    const alerts = this.deps.db.listAlerts(20);
    return {
      generatedAt: now.toISOString(),
      lastSyncAt: this.deps.quota.getLastSyncAt(),
      nextSyncAt: this.deps.quota.getNextSyncAt(),
      monitoringPaused: this.deps.quota.isPaused(),
      connection: ctx.connection,
      counts: {
        providers: providers.length,
        connectedProviders: providers.filter((provider) => provider.connection === "connected" || provider.connection === "observed").length,
        models: this.deps.catalog.modelCount(),
        observedModels: observedModels.length,
        requestsToday: totalsFromAggregate(usageToday).requests,
        tokensToday: totalsFromAggregate(usageToday).totalTokens,
      },
      usageToday: totalsFromAggregate(usageToday),
      usage7d: totalsFromAggregate(usage7d),
      quota: {
        total: allLimits.length,
        official: allLimits.filter((limit) => limit.reliability === "official").length,
        header: allLimits.filter((limit) => limit.reliability === "header").length,
        estimated: allLimits.filter((limit) => limit.reliability === "estimated").length,
        manual: allLimits.filter((limit) => limit.reliability === "manual").length,
        unavailable: allLimits.filter((limit) => limit.reliability === "unavailable").length,
        nearLimit: nearLimit.length,
        exhausted: allLimits.filter((limit) => limit.exhausted === true || limit.state === "exhausted").length,
        sharedAvailable: allLimits.filter((limit) => limit.shared && limit.exhausted !== true && (limit.percentUsed ?? 0) < 100).length,
      },
      providers,
      topModels,
      series,
      series7d,
      nearLimit,
      current: active,
      alertsUnread: this.deps.db.unreadAlertCount(),
      alerts,
      recentActivity: this.deps.db.listActivity({ limit: 24 }),
    };
  }

  listQuotas(providerID?: string): QuotaLimit[] {
    const ctx = this.queryContext("30d");
    const providers = providerID ? [providerID] : this.listProviderIDs();
    const limits = dedupeLimits(providers.flatMap((id) => this.buildProviderSummary(id, ctx).limits));
    return limits.sort((a, b) => {
      const byProvider = a.providerName.localeCompare(b.providerName, "pt-BR");
      if (byProvider !== 0) return byProvider;
      return (b.percentUsed ?? -1) - (a.percentUsed ?? -1);
    });
  }

  listActivity(query: ActivityQuery): ActivityEvent[] {
    return this.deps.db.listActivity(query);
  }

  listAlerts(): AlertRecord[] {
    return this.deps.db.listAlerts(300);
  }

  listObservedMessages(): ObservedMessage[] {
    return this.deps.db.getUsageRows("1970-01-01T00:00:00.000Z", new Date().toISOString()).map((row) => ({
      id: row.id,
      sessionID: row.session_id,
      providerID: row.provider_id,
      modelID: row.model_id,
      variant: row.variant,
      inputTokens: row.input_tokens,
      outputTokens: row.output_tokens,
      reasoningTokens: row.reasoning_tokens,
      cacheReadTokens: row.cache_read_tokens,
      cacheWriteTokens: row.cache_write_tokens,
      costUsd: row.cost_usd,
      createdAt: row.created_at,
      completedAt: row.completed_at,
    }));
  }

  private genericPanel(providerID: string, settings: AppSettings): string | undefined {
    return settings.genericAdapters.find((config) => config.providerID === providerID)?.officialPanelURL;
  }
}

function modelKey(providerID: string, modelID: string): string {
  return `${providerID}${MODEL_KEY_SEPARATOR}${modelID}`;
}

function totalsFromPoint(point: UsagePointRow): UsageTotals {
  return {
    requests: 1,
    inputTokens: point.input_tokens,
    outputTokens: point.output_tokens,
    reasoningTokens: point.reasoning_tokens,
    cacheReadTokens: point.cache_read_tokens,
    cacheWriteTokens: point.cache_write_tokens,
    totalTokens: point.total_tokens,
    costUsd: point.cost_usd,
    lastUsedAt: point.created_at,
  };
}

export function dedupeLimits(limits: QuotaLimit[]): QuotaLimit[] {
  const seen = new Set<string>();
  const out: QuotaLimit[] = [];
  for (const limit of limits) {
    if (!limit || !limit.key || seen.has(limit.key)) continue;
    seen.add(limit.key);
    out.push(limit);
  }
  return out;
}

export function aggregateQuotaState(limits: QuotaLimit[]): QuotaState {
  if (!limits.length) return "unknown";
  const states = new Set(limits.map((limit) => limit.state));
  if (states.has("exhausted")) return "exhausted";
  if (states.has("critical")) return "critical";
  if (states.has("warning")) return "warning";
  if (states.has("healthy")) return "healthy";
  return "unknown";
}

function providerReliability(limits: QuotaLimit[], reliability: Reliability | undefined): Reliability {
  if (limits.some((limit) => limit.reliability === "official")) return "official";
  if (limits.some((limit) => limit.reliability === "header")) return "header";
  if (limits.some((limit) => limit.reliability === "estimated")) return "estimated";
  if (limits.some((limit) => limit.reliability === "manual")) return "manual";
  return reliability === "unavailable" ? "unavailable" : (reliability ?? "unavailable");
}

function filterModelLimits(limits: QuotaLimit[], modelID: string): QuotaLimit[] {
  return limits.filter((limit) => limit.modelID === modelID && limit.scope === "model");
}

function defaultNotes(adapterID: string, credentialLinked: boolean): string[] {
  if (adapterID === "unsupported") {
    return ["Uso observado pelo histórico do OpenCode. Nenhuma cota é inventada para este provedor."];
  }
  if (adapterID === "opencode") {
    return ["Cota do workspace consultada na API local do OpenCode, quando disponível. Nenhum limite é estimado sem origem declarada."];
  }
  if (adapterID === "groq" && !credentialLinked) {
    return ["Groq não expõe cota restante por endpoint. Cotas aparecem quando cabeçalhos reais são capturados pelo coletor opcional."];
  }
  if (adapterID === "google") {
    return ["Google AI Studio não expõe cota restante por endpoint. Use limites manuais para estimativas locais."];
  }
  if (!credentialLinked) {
    return ["Credencial não vinculada. Vincule uma chave em Configurações → Credenciais para ativar a consulta de cota."];
  }
  return [];
}

function isLocalURL(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const hostname = new URL(value).hostname;
    return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1";
  } catch {
    return false;
  }
}

export function quotaPercent(used: number | undefined, total: number | undefined): number | undefined {
  return computePercent(used, total);
}
