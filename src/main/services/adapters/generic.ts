import type { AccountFact, CredentialTestResult, GenericAdapterConfig, QuotaLimit } from "../../../shared/types";
import { computePercent, computeRemaining, makeQuotaLimit, nextQuotaReset } from "../../../shared/quota";
import { fetchJson } from "../../lib/http";
import { safeErrorMessage } from "../../lib/errors";
import type { AdapterContext, AdapterOutcome, ProviderAdapter } from "./types";
import { fact, isoValue, numberValue, resolveJsonPath, textValue } from "./utils";

export class GenericAdapter implements ProviderAdapter {
  readonly id = "generic" as const;
  readonly name = "Adaptador genérico";
  readonly requiresCredential = false;
  readonly defaultRefreshMs = 60_000;

  supports(providerID: string, settings: AdapterContext["settings"]): boolean {
    return settings.genericAdapters.some((config) => config.providerID === providerID);
  }

  configs(context: AdapterContext): GenericAdapterConfig[] {
    return context.settings.genericAdapters.filter((config) => config.enabled && config.providerID === context.providerID);
  }

  async fetch(context: AdapterContext): Promise<AdapterOutcome> {
    const configs = this.configs(context);
    const limits: QuotaLimit[] = [];
    const facts: AccountFact[] = [];
    const notes: string[] = [];
    const nowIso = context.now.toISOString();
    if (!configs.length) {
      return {
        limits,
        accountFacts: facts,
        freeModelIDs: [],
        reliability: "unavailable",
        notes: ["Nenhum adaptador genérico ativo para este provedor."],
        cacheMs: 60_000,
      };
    }
    for (const config of configs) {
      try {
        const response = await fetchJson<unknown>(config.endpoint, {
          method: config.method,
          headers: this.headers(config, context.credential),
          body: config.method === "POST" ? config.body : undefined,
          timeoutMs: 12_000,
          signal: context.signal,
          providerID: context.providerID,
          source: `${config.method} ${safeEndpointLabel(config.endpoint)}`,
        });
        const used = numberValue(resolveJsonPath(response.data, config.paths.used));
        const totalPath = config.paths.total ? numberValue(resolveJsonPath(response.data, config.paths.total)) : undefined;
        const remainingPath = config.paths.remaining ? numberValue(resolveJsonPath(response.data, config.paths.remaining)) : undefined;
        const remaining = computeRemaining(totalPath, used, remainingPath);
        const total = totalPath ?? (used !== undefined && remaining !== undefined ? used + remaining : undefined);
        const resetAtPath = config.paths.resetAt ? isoValue(resolveJsonPath(response.data, config.paths.resetAt)) : undefined;
        const periodStart = config.paths.periodStart ? isoValue(resolveJsonPath(response.data, config.paths.periodStart)) : undefined;
        const periodEnd = config.paths.periodEnd ? isoValue(resolveJsonPath(response.data, config.paths.periodEnd)) : undefined;
        const resetRule =
          config.resetRule === "daily"
            ? "day"
            : config.resetRule === "weekly"
              ? "week"
              : config.resetRule === "monthly"
                ? "month"
                : config.resetRule;
        const computedReset =
          resetRule === "api"
            ? resetAtPath ?? periodEnd
            : resetRule === "rolling"
              ? undefined
              : nextQuotaReset(resetRule, config.resetTimezone, context.now).toISOString();
        const accountLabel = config.paths.accountLabel ? textValue(resolveJsonPath(response.data, config.paths.accountLabel)) : "";
        if (used === undefined && total === undefined && remaining === undefined) {
          notes.push(`${config.label}: a resposta não contém os campos mapeados.`);
          continue;
        }
        const percent = computePercent(used, total);
        limits.push(
          makeQuotaLimit({
            key: `generic:${config.id}`,
            providerID: context.providerID,
            providerName: context.providerName,
            modelID: config.scope === "model" ? config.providerID : undefined,
            label: config.label,
            description: `Mapeamento personalizado de ${config.method} ${safeEndpointLabel(config.endpoint)}.`,
            type: config.limitType,
            unit: config.unit,
            scope: config.scope,
            total,
            used,
            remaining,
            periodStart,
            periodEnd,
            resetAt: computedReset,
            resetSource: resetAtPath || periodEnd ? "api" : config.resetRule === "api" ? "unknown" : "manual",
            reliability: config.reliability,
            observedAt: nowIso,
            source: `${config.method} ${safeEndpointLabel(config.endpoint)} — adaptador genérico`,
            shared: config.shared || config.scope === "shared",
            exhausted: remaining === 0 ? true : undefined,
            notes: config.resetRule === "api" ? "Reset conforme campo mapeado na resposta; nenhuma data foi presumida." : `Reset calculado pela regra configurada (${config.resetRule}, ${config.resetTimezone}).`,
            accountLabel: accountLabel || undefined,
          }),
        );
        if (accountLabel) {
          facts.push(
            fact({
              key: `generic:${config.id}:account`,
              label: "Conta",
              value: accountLabel,
              reliability: config.reliability,
              source: config.label,
              observedAt: nowIso,
            }),
          );
        }
        facts.push(
          fact({
            key: `generic:${config.id}:percent`,
            label: `${config.label} — percentual`,
            value: percent !== undefined ? `${percent.toFixed(1)}%` : "não informado",
            reliability: config.reliability,
            source: config.label,
            observedAt: nowIso,
          }),
        );
      } catch (error) {
        notes.push(`${config.label}: ${safeErrorMessage(error)}`);
      }
    }
    const reliability = limits.length ? (limits.some((limit) => limit.reliability === "official") ? "official" : limits.some((limit) => limit.reliability === "header") ? "header" : "manual") : "unavailable";
    return {
      limits,
      accountFacts: facts,
      freeModelIDs: [],
      reliability,
      notes: notes.length ? notes : ["Consulta concluída usando o mapeamento configurado pelo usuário."],
      cacheMs: Math.min(...configs.map((config) => config.refreshMs), 60_000),
    };
  }

  private headers(config: GenericAdapterConfig, credential: string | null): Record<string, string> {
    const headers: Record<string, string> = { ...(config.headers ?? {}) };
    if (config.authType === "bearer" && credential) headers.Authorization = `Bearer ${credential}`;
    if (config.authType === "header" && credential) headers[config.authHeader || "Authorization"] = credential;
    return headers;
  }

  async testCredential(context: AdapterContext): Promise<CredentialTestResult> {
    const configs = this.configs(context);
    if (!configs.length) return { ok: false, message: "Nenhum adaptador genérico configurado." };
    const config = configs[0];
    try {
      const response = await fetchJson<unknown>(config.endpoint, {
        method: config.method,
        headers: this.headers(config, context.credential),
        body: config.method === "POST" ? config.body : undefined,
        timeoutMs: 12_000,
        providerID: context.providerID,
        source: `${config.method} ${safeEndpointLabel(config.endpoint)}`,
      });
      const used = numberValue(resolveJsonPath(response.data, config.paths.used));
      const total = config.paths.total ? numberValue(resolveJsonPath(response.data, config.paths.total)) : undefined;
      return {
        ok: true,
        message: "Endpoint respondeu e o mapeamento foi resolvido.",
        details: {
          status: response.status,
          used: used ?? null,
          total: total ?? null,
          ms: response.durationMs,
        },
      };
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
  }
}

export class UnsupportedAdapter implements ProviderAdapter {
  readonly id = "unsupported" as const;
  readonly name = "Uso observado";
  readonly requiresCredential = false;
  readonly defaultRefreshMs = 60_000;

  supports(): boolean {
    return true;
  }

  async fetch(context: AdapterContext): Promise<AdapterOutcome> {
    return {
      limits: [],
      accountFacts: [],
      freeModelIDs: [],
      reliability: "unavailable",
      notes: [
        `${context.providerName} não possui adaptador de cota conhecido. O app exibe apenas o uso real observado no OpenCode, sem inventar percentuais.`,
        "Você pode criar um adaptador genérico em Configurações → Adaptadores para mapear um endpoint real.",
      ],
      cacheMs: 300_000,
    };
  }

  async testCredential(): Promise<CredentialTestResult> {
    return { ok: false, message: "Não há verificação de cota disponível para este provedor." };
  }
}

function safeEndpointLabel(endpoint: string): string {
  try {
    const url = new URL(endpoint);
    return `${url.hostname}${url.pathname}`;
  } catch {
    return "endpoint configurado";
  }
}
