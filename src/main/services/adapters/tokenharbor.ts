import type { AccountFact, CredentialTestResult, QuotaLimit } from "../../../shared/types";
import { makeQuotaLimit } from "../../../shared/quota";
import { fetchJson } from "../../lib/http";
import { safeErrorMessage } from "../../lib/errors";
import type { AdapterContext, AdapterOutcome, ProviderAdapter } from "./types";
import { MissingCredentialError } from "./types";
import { asArray, asRecord, fact, isoValue, numberValue, booleanValue } from "./utils";

const API_URL = "https://tokenharbor.ai/api/cli/free-tier";

interface FreeTierResponse {
  plan_name?: string | null;
  models?: string[];
  models_enabled?: boolean;
  on_plan?: boolean;
  campaign?: boolean;
  req_used?: number;
  reset_at?: string;
  unlocked?: boolean;
  used_pct?: number;
  activated?: boolean;
  exhausted?: boolean;
  rpm_limit?: number;
  buffer_pct?: number;
  plan_used_pct?: number;
  base_share_pct?: number;
  campaign_label?: string;
  period_ends_at?: string;
  plan_exhausted?: boolean;
  period_started_at?: string;
}

export class TokenHarborAdapter implements ProviderAdapter {
  readonly id = "tokenharbor" as const;
  readonly name = "Token Harbor";
  readonly requiresCredential = true;
  readonly officialPanelURL = "https://tokenharbor.ai/models";
  readonly defaultRefreshMs = 60_000;
  readonly credentialPrefixes = ["thk_"];

  supports(providerID: string): boolean {
    return providerID === "tokenharbor";
  }

  async fetch(context: AdapterContext): Promise<AdapterOutcome> {
    if (!context.credential) throw new MissingCredentialError(context.providerID);
    const response = await fetchJson<FreeTierResponse>(API_URL, {
      headers: { Authorization: `Bearer ${context.credential}` },
      providerID: context.providerID,
      source: "GET /api/cli/free-tier",
      timeoutMs: 12_000,
      signal: context.signal,
    });
    const data = asRecord(response.data) as FreeTierResponse;
    const nowIso = context.now.toISOString();
    const limits: QuotaLimit[] = [];
    const facts: AccountFact[] = [];
    const notes: string[] = [];
    const freeModels = asArray(data.models).filter((model): model is string => typeof model === "string");
    const usedPct = numberValue(data.used_pct);
    const exhausted = booleanValue(data.exhausted);
    const periodStart = isoValue(data.period_started_at);
    const periodEnd = isoValue(data.period_ends_at) ?? isoValue(data.reset_at);

    if (usedPct !== undefined) {
      limits.push(
        makeQuotaLimit({
          key: "tokenharbor:free-shared",
          providerID: context.providerID,
          providerName: context.providerName,
          label: "Cota gratuita compartilhada",
          description: "Percentual da cota gratuita compartilhada do Token Harbor, exatamente como retornado pela API.",
          type: "SHARED",
          unit: "percent",
          scope: "shared",
          total: 100,
          used: usedPct,
          periodStart,
          periodEnd,
          resetAt: periodEnd,
          resetSource: periodEnd ? "api" : "unknown",
          reliability: "official",
          observedAt: nowIso,
          source: "GET https://tokenharbor.ai/api/cli/free-tier — used_pct",
          shared: true,
          exhausted: exhausted ?? null,
          notes:
            exhausted === false && usedPct >= 100
              ? "A API informa 100% da cota compartilhada usada, mas exhausted=false. O estado é exibido exatamente como informado, sem presumir disponibilidade."
              : "Cota compartilhada entre os modelos gratuitos. Exibida uma única vez para evitar duplicação.",
          raw: {
            used_pct: usedPct,
            exhausted: exhausted ?? null,
            base_share_pct: numberValue(data.base_share_pct) ?? null,
            buffer_pct: numberValue(data.buffer_pct) ?? null,
            plan_used_pct: numberValue(data.plan_used_pct) ?? null,
            req_used: numberValue(data.req_used) ?? null,
            rpm_limit: numberValue(data.rpm_limit) ?? null,
          },
        }),
      );
    }

    if (freeModels.length) {
      facts.push(
        fact({
          key: "tokenharbor:free-models",
          label: "Modelos gratuitos habilitados",
          value: freeModels.length,
          unit: "count",
          detail: freeModels.join(", "),
          reliability: "official",
          source: "GET /api/cli/free-tier — models",
          observedAt: nowIso,
        }),
      );
    }
    const reqUsed = numberValue(data.req_used);
    if (reqUsed !== undefined) {
      facts.push(
        fact({
          key: "tokenharbor:req-used",
          label: "Requisições no período (API)",
          value: reqUsed,
          unit: "requests",
          reliability: "official",
          source: "GET /api/cli/free-tier — req_used",
          observedAt: nowIso,
        }),
      );
    }
    const rpm = numberValue(data.rpm_limit);
    if (rpm !== undefined && rpm > 0) {
      facts.push(
        fact({
          key: "tokenharbor:rpm-limit",
          label: "Limite de RPM informado",
          value: rpm,
          unit: "requests",
          detail: "A API informa o limite, mas não o uso por minuto.",
          reliability: "official",
          source: "GET /api/cli/free-tier — rpm_limit",
          observedAt: nowIso,
        }),
      );
    }
    for (const key of ["on_plan", "activated", "unlocked", "plan_exhausted"] as const) {
      const value = booleanValue(data[key]);
      if (value !== undefined) {
        facts.push(
          fact({
            key: `tokenharbor:${key}`,
            label: labelForFlag(key),
            value: value ? "Sim" : "Não",
            reliability: "official",
            source: `GET /api/cli/free-tier — ${key}`,
            observedAt: nowIso,
          }),
        );
      }
    }
    if (periodStart && periodEnd) {
      notes.push("O período da cota é retornado pela API em UTC e exibido no fuso local configurado.");
    } else {
      notes.push("A API não informou o período completo de reset; nenhum horário foi presumido.");
    }
    if (data.plan_name) notes.push(`Plano informado: ${data.plan_name}.`);
    if (data.campaign_label) notes.push(`Campanha informada: ${data.campaign_label}.`);
    notes.push("Respostas são armazenadas em cache local por cerca de 60 segundos para reduzir consultas ao provedor.");

    return {
      limits,
      accountFacts: facts,
      freeModelIDs: freeModels,
      reliability: "official",
      notes,
      cacheMs: Math.max(response.cacheMaxAgeMs ?? 0, 60_000),
      accountLabel: data.plan_name ?? undefined,
      isFreeTier: true,
      credentialValid: true,
    };
  }

  async testCredential(context: AdapterContext): Promise<CredentialTestResult> {
    if (!context.credential) return { ok: false, message: "Nenhuma credencial vinculada." };
    try {
      const response = await fetchJson<FreeTierResponse>(API_URL, {
        headers: { Authorization: `Bearer ${context.credential}` },
        providerID: context.providerID,
        source: "GET /api/cli/free-tier",
        timeoutMs: 12_000,
      });
      const data = asRecord(response.data);
      return {
        ok: true,
        message: "Credencial aceita pelo Token Harbor.",
        isFreeTier: true,
        details: {
          used_pct: numberValue(data.used_pct) ?? null,
          exhausted: booleanValue(data.exhausted) ?? null,
          models: asArray(data.models).length,
          period_ends_at: typeof data.period_ends_at === "string" ? data.period_ends_at : null,
        },
      };
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
  }
}

function labelForFlag(key: string): string {
  switch (key) {
    case "on_plan":
      return "Em plano";
    case "activated":
      return "Free tier ativado";
    case "unlocked":
      return "Desbloqueado";
    case "plan_exhausted":
      return "Plano esgotado";
    default:
      return key;
  }
}
