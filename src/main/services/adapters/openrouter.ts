import type { CredentialTestResult, QuotaLimit } from "../../../shared/types";
import { makeQuotaLimit } from "../../../shared/quota";
import { fetchJson } from "../../lib/http";
import { ProviderFetchError, safeErrorMessage } from "../../lib/errors";
import type { AdapterContext, AdapterOutcome, ProviderAdapter } from "./types";
import { MissingCredentialError } from "./types";
import { asRecord, fact, isoValue, numberValue, booleanValue, textValue } from "./utils";

const API_URL = "https://openrouter.ai/api/v1/key";

interface OpenRouterKeyData {
  data?: {
    label?: string;
    limit?: number | null;
    limit_reset?: string | null;
    limit_remaining?: number | null;
    usage?: number;
    usage_daily?: number;
    usage_weekly?: number;
    usage_monthly?: number;
    is_free_tier?: boolean;
    is_management_key?: boolean;
    free_model_daily_requests?: {
      used?: number;
      limit?: number;
      remaining?: number;
    };
    rate_limit?: { requests?: number; interval?: string; note?: string };
  };
}

export class OpenRouterAdapter implements ProviderAdapter {
  readonly id = "openrouter" as const;
  readonly name = "OpenRouter";
  readonly requiresCredential = true;
  readonly officialPanelURL = "https://openrouter.ai/settings/keys";
  readonly defaultRefreshMs = 60_000;
  readonly credentialPrefixes = ["sk-or-"];

  supports(providerID: string): boolean {
    return providerID === "openrouter";
  }

  async fetch(context: AdapterContext): Promise<AdapterOutcome> {
    if (!context.credential) throw new MissingCredentialError(context.providerID);
    const nowIso = context.now.toISOString();
    const response = await fetchJson<OpenRouterKeyData>(API_URL, {
      headers: { Authorization: `Bearer ${context.credential}` },
      providerID: context.providerID,
      source: "GET /api/v1/key",
      timeoutMs: 12_000,
      signal: context.signal,
    });
    const data = asRecord(response.data.data);
    const limits: QuotaLimit[] = [];
    const facts = [];
    const notes: string[] = [];
    const label = textValue(data.label);
    const isFree = booleanValue(data.is_free_tier);

    const freeDaily = asRecord(data.free_model_daily_requests);
    const freeLimit = numberValue(freeDaily.limit);
    const freeUsed = numberValue(freeDaily.used);
    const freeRemaining = numberValue(freeDaily.remaining);
    if (freeLimit !== undefined && freeLimit > 0) {
      limits.push(
        makeQuotaLimit({
          key: "openrouter:free-models-daily",
          providerID: context.providerID,
          providerName: context.providerName,
          label: "Modelos gratuitos — requisições por dia",
          description: "Cota diária compartilhada dos modelos gratuitos, informada pela API oficial da OpenRouter.",
          type: "RPD",
          unit: "requests",
          scope: "shared",
          total: freeLimit,
          used: freeUsed,
          remaining: freeRemaining,
          reliability: "official",
          observedAt: nowIso,
          source: "GET https://openrouter.ai/api/v1/key — free_model_daily_requests",
          resetSource: "unknown",
          shared: true,
          notes: "A OpenRouter informa o limite e o uso, mas não o horário exato de reset desta cota. Horário de reset não presumido.",
          raw: {
            limit: freeLimit,
            used: freeUsed ?? null,
            remaining: freeRemaining ?? null,
          },
        }),
      );
    }

    const keyLimit = numberValue(data.limit);
    const keyRemaining = numberValue(data.limit_remaining);
    if (keyLimit !== undefined && keyLimit > 0) {
      limits.push(
        makeQuotaLimit({
          key: "openrouter:key-credit-limit",
          providerID: context.providerID,
          providerName: context.providerName,
          label: "Limite de crédito da chave",
          description: `Limite de gasto configurado para esta chave${typeof data.limit_reset === "string" ? ` (reset: ${data.limit_reset})` : ""}.`,
          type: "CREDITS",
          unit: "usd",
          scope: "provider",
          total: keyLimit,
          used: keyRemaining !== undefined ? Math.max(0, keyLimit - keyRemaining) : undefined,
          remaining: keyRemaining,
          reliability: "official",
          observedAt: nowIso,
          source: "GET https://openrouter.ai/api/v1/key — limit / limit_remaining",
          resetSource: data.limit_reset ? "documented" : "unknown",
          shared: true,
          notes: data.limit_reset ? "O campo limit_reset da API indica a política de reset, não uma data absoluta." : "A API não informa data absoluta de reset para este limite.",
        }),
      );
    }

    const usageMonthly = numberValue(data.usage_monthly);
    const usageDaily = numberValue(data.usage_daily);
    const usageWeekly = numberValue(data.usage_weekly);
    const usageTotal = numberValue(data.usage);
    if (usageMonthly !== undefined) {
      facts.push(
        fact({
          key: "openrouter:usage-monthly",
          label: "Gasto oficial no mês",
          value: usageMonthly,
          unit: "usd",
          reliability: "official",
          source: "GET /api/v1/key — usage_monthly",
          observedAt: nowIso,
        }),
      );
    }
    if (usageDaily !== undefined) {
      facts.push(
        fact({ key: "openrouter:usage-daily", label: "Gasto oficial hoje (API)", value: usageDaily, unit: "usd", reliability: "official", source: "GET /api/v1/key — usage_daily", observedAt: nowIso }),
      );
    }
    if (usageWeekly !== undefined) {
      facts.push(
        fact({ key: "openrouter:usage-weekly", label: "Gasto oficial na semana", value: usageWeekly, unit: "usd", reliability: "official", source: "GET /api/v1/key — usage_weekly", observedAt: nowIso }),
      );
    }
    if (usageTotal !== undefined) {
      facts.push(
        fact({ key: "openrouter:usage-total", label: "Gasto total oficial", value: usageTotal, unit: "usd", reliability: "official", source: "GET /api/v1/key — usage", observedAt: nowIso }),
      );
    }
    if (isFree !== undefined) {
      facts.push(
        fact({
          key: "openrouter:free-tier",
          label: "Conta gratuita",
          value: isFree ? "Sim" : "Não",
          reliability: "official",
          source: "GET /api/v1/key — is_free_tier",
          observedAt: nowIso,
        }),
      );
    }
    if (label) {
      facts.push(fact({ key: "openrouter:label", label: "Rótulo da chave", value: label, reliability: "official", source: "GET /api/v1/key — label", observedAt: nowIso }));
    }

    if (!limits.length) {
      notes.push("A API respondeu, mas não informou limites quantitativos para esta chave. O uso oficial aparece nos dados da conta.");
    }
    if (isFree === false) notes.push("Conta classificada pela OpenRouter como não gratuita.");
    notes.push("A OpenRouter não expõe cotas de RPM/TPM por modelo nesta chave; os medidores exibidos são apenas os campos oficiais retornados.");

    return {
      limits,
      accountFacts: facts,
      freeModelIDs: [],
      reliability: "official",
      notes,
      cacheMs: 60_000,
      accountLabel: label || undefined,
      isFreeTier: isFree,
      credentialValid: true,
    };
  }

  async testCredential(context: AdapterContext): Promise<CredentialTestResult> {
    if (!context.credential) return { ok: false, message: "Nenhuma credencial vinculada." };
    try {
      const response = await fetchJson<OpenRouterKeyData>(API_URL, {
        headers: { Authorization: `Bearer ${context.credential}` },
        providerID: context.providerID,
        source: "GET /api/v1/key",
        timeoutMs: 12_000,
      });
      const data = asRecord(response.data.data);
      const isFree = booleanValue(data.is_free_tier);
      const label = textValue(data.label);
      return {
        ok: true,
        message: "Credencial aceita pela OpenRouter.",
        accountLabel: label || undefined,
        isFreeTier: isFree,
        details: {
          is_free_tier: isFree ?? null,
          usage_monthly: numberValue(data.usage_monthly) ?? null,
          free_daily_used: numberValue(asRecord(data.free_model_daily_requests).used) ?? null,
          free_daily_limit: numberValue(asRecord(data.free_model_daily_requests).limit) ?? null,
        },
      };
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
  }
}
