import type { AccountFact, CredentialTestResult, LimitType, QuotaLimit } from "../../../shared/types";
import { formatCountdown, makeQuotaLimit, parseGoDuration } from "../../../shared/quota";
import { fetchJson } from "../../lib/http";
import { safeErrorMessage } from "../../lib/errors";
import type { HeaderEventRow } from "../../lib/database";
import type { AdapterContext, AdapterOutcome, ProviderAdapter } from "./types";
import { asRecord, fact, numberValue } from "./utils";

const MODELS_URL = "https://api.groq.com/openai/v1/models";

export class GroqAdapter implements ProviderAdapter {
  readonly id = "groq" as const;
  readonly name = "Groq";
  readonly requiresCredential = false;
  readonly officialPanelURL = "https://console.groq.com/settings/limits";
  readonly defaultRefreshMs = 30_000;
  readonly credentialPrefixes = ["gsk_"];

  supports(providerID: string): boolean {
    return providerID === "groq";
  }

  async fetch(context: AdapterContext): Promise<AdapterOutcome> {
    const nowIso = context.now.toISOString();
    const since = new Date(context.now.getTime() - 6 * 3_600_000).toISOString();
    const allEvents = context.db.listHeaderEvents("groq", since, 300);
    const modelEvents = new Map<string, HeaderEventRow>();
    let accountEvent: HeaderEventRow | null = null;
    for (const event of allEvents) {
      if (event.model_id) {
        if (!modelEvents.has(event.model_id)) modelEvents.set(event.model_id, event);
      } else if (!accountEvent) {
        accountEvent = event;
      }
    }
    const events = modelEvents.size > 0 ? [...modelEvents.values()] : accountEvent ? [accountEvent] : [];
    const limits: QuotaLimit[] = [];
    const facts: AccountFact[] = [];
    const notes: string[] = [];
    let captured = 0;
    for (const event of events) {
      const parsed = this.parseEvent(event, context);
      if (!parsed) continue;
      captured += 1;
      limits.push(...parsed);
    }
    if (captured === 0) {
      notes.push(
        "O Groq não oferece endpoint para consultar cota restante e o app não dispara requisições artificiais. As cotas aparecem após respostas reais com cabeçalhos x-ratelimit-*, capturadas pelo coletor opcional.",
      );
    } else {
      notes.push("Valores extraídos exclusivamente de cabeçalhos reais de respostas do Groq. Nenhuma requisição artificial foi feita para obter cotas.");
      notes.push("Cada janela (requisições e tokens) é exibida como medidor independente; os valores não são combinados em um percentual único.");
      facts.push(
        fact({
          key: "groq:last-header",
          label: "Último cabeçalho capturado",
          value: events[0]?.at ?? nowIso,
          reliability: "header",
          source: "Coletor local de cabeçalhos",
          observedAt: events[0]?.at ?? nowIso,
          detail: `${captured} modelo(s) com janela válida.`,
        }),
      );
    }
    return {
      limits,
      accountFacts: facts,
      freeModelIDs: [],
      reliability: limits.length ? "header" : "unavailable",
      notes,
      cacheMs: 15_000,
      credentialValid: null,
    };
  }

  private parseEvent(event: HeaderEventRow, context: AdapterContext): QuotaLimit[] | null {
    let headers: Record<string, string>;
    try {
      headers = JSON.parse(event.headers) as Record<string, string>;
    } catch {
      return null;
    }
    const observedAt = event.at;
    const observedMs = Date.parse(observedAt);
    if (!Number.isFinite(observedMs)) return null;
    const modelID = event.model_id ?? undefined;
    const out: QuotaLimit[] = [];
    const requestLimit = numberValue(headers["x-ratelimit-limit-requests"]);
    const requestRemaining = numberValue(headers["x-ratelimit-remaining-requests"]);
    const requestReset = parseGoDuration(headers["x-ratelimit-reset-requests"]);
    const tokenLimit = numberValue(headers["x-ratelimit-limit-tokens"]);
    const tokenRemaining = numberValue(headers["x-ratelimit-remaining-tokens"]);
    const tokenReset = parseGoDuration(headers["x-ratelimit-reset-tokens"]);
    if (requestLimit !== undefined && requestLimit > 0) {
      const resetAt = requestReset !== undefined ? new Date(observedMs + requestReset).toISOString() : undefined;
      if (resetAt && Date.parse(resetAt) < context.now.getTime() - 60_000) return null;
      if (!resetAt && context.now.getTime() - observedMs > 10 * 60_000) return null;
      const type = classifyWindow(requestReset, false);
      const used = requestRemaining !== undefined ? Math.max(0, requestLimit - requestRemaining) : undefined;
      out.push(
        makeQuotaLimit({
          key: `groq:${modelID ?? "account"}:requests`,
          providerID: context.providerID,
          providerName: context.providerName,
          modelID,
          modelName: modelID,
          label: `${labelForType(type, false)} (cabeçalho)`,
          description: "Janela de requisições reportada pelo Groq no cabeçalho da resposta.",
          type,
          unit: "requests",
          scope: modelID ? "model" : "provider",
          total: requestLimit,
          used,
          remaining: requestRemaining,
          resetAt,
          resetSource: resetAt ? "header" : "unknown",
          reliability: "header",
          observedAt,
          source: "Cabeçalho x-ratelimit-* de resposta real do Groq",
          shared: false,
          exhausted: requestRemaining === 0 ? true : null,
          notes: resetAt ? `Reset calculado a partir do cabeçalho (${formatCountdown(resetAt, context.now)}).` : "O cabeçalho não informou a janela de reset.",
          raw: {
            limit: requestLimit,
            remaining: requestRemaining ?? null,
            reset: headers["x-ratelimit-reset-requests"] ?? null,
            model: modelID ?? null,
          },
        }),
      );
    }
    if (tokenLimit !== undefined && tokenLimit > 0) {
      const resetAt = tokenReset !== undefined ? new Date(observedMs + tokenReset).toISOString() : undefined;
      if (resetAt && Date.parse(resetAt) < context.now.getTime() - 60_000) return out.length ? out : null;
      if (!resetAt && context.now.getTime() - observedMs > 10 * 60_000) return out.length ? out : null;
      const type = classifyWindow(tokenReset, true);
      const used = tokenRemaining !== undefined ? Math.max(0, tokenLimit - tokenRemaining) : undefined;
      out.push(
        makeQuotaLimit({
          key: `groq:${modelID ?? "account"}:tokens`,
          providerID: context.providerID,
          providerName: context.providerName,
          modelID,
          modelName: modelID,
          label: `${labelForType(type, true)} (cabeçalho)`,
          description: "Janela de tokens reportada pelo Groq no cabeçalho da resposta.",
          type,
          unit: "tokens",
          scope: modelID ? "model" : "provider",
          total: tokenLimit,
          used,
          remaining: tokenRemaining,
          resetAt,
          resetSource: resetAt ? "header" : "unknown",
          reliability: "header",
          observedAt,
          source: "Cabeçalho x-ratelimit-* de resposta real do Groq",
          shared: false,
          exhausted: tokenRemaining === 0 ? true : null,
          notes: resetAt ? `Reset calculado a partir do cabeçalho (${formatCountdown(resetAt, context.now)}).` : "O cabeçalho não informou a janela de reset.",
          raw: {
            limit: tokenLimit,
            remaining: tokenRemaining ?? null,
            reset: headers["x-ratelimit-reset-tokens"] ?? null,
            model: modelID ?? null,
          },
        }),
      );
    }
    return out.length ? out : null;
  }

  async testCredential(context: AdapterContext): Promise<CredentialTestResult> {
    if (!context.credential) return { ok: false, message: "Nenhuma credencial vinculada." };
    try {
      const response = await fetchJson<{ data?: unknown[] }>(MODELS_URL, {
        headers: { Authorization: `Bearer ${context.credential}` },
        providerID: context.providerID,
        source: "GET /openai/v1/models",
        timeoutMs: 12_000,
      });
      return {
        ok: true,
        message: "Credencial aceita pelo Groq. Nenhuma cota foi consumida por esta verificação explícita.",
        details: {
          models: Array.isArray(response.data.data) ? response.data.data.length : null,
          rate_limit_headers_present: Object.keys(response.headers).some((key) => key.startsWith("x-ratelimit-")) ? "sim" : "não",
        },
      };
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
  }
}

function classifyWindow(resetMs: number | undefined, tokens: boolean): LimitType {
  if (resetMs === undefined) return tokens ? "CUSTOM" : "CUSTOM";
  if (resetMs <= 5 * 60_000) return tokens ? "TPM" : "RPM";
  if (resetMs <= 2 * 3_600_000) return tokens ? "CUSTOM" : "RPH";
  if (resetMs <= 26 * 3_600_000) return tokens ? "TPD" : "RPD";
  return "CUSTOM";
}

function labelForType(type: LimitType, tokens: boolean): string {
  switch (type) {
    case "RPM":
      return "Requisições por minuto";
    case "RPH":
      return "Requisições por hora";
    case "RPD":
      return "Requisições por dia";
    case "TPM":
      return "Tokens por minuto";
    case "TPD":
      return "Tokens por dia";
    default:
      return tokens ? "Tokens — janela informada" : "Requisições — janela informada";
  }
}
