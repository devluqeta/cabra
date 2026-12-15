import type { AccountFact, CredentialTestResult, QuotaLimit } from "../../../shared/types";
import { fetchJson } from "../../lib/http";
import { safeErrorMessage } from "../../lib/errors";
import type { AdapterContext, AdapterOutcome, ProviderAdapter } from "./types";
import { fact } from "./utils";

const MODELS_URL = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=5";

export class GoogleAdapter implements ProviderAdapter {
  readonly id = "google" as const;
  readonly name = "Google AI Studio";
  readonly requiresCredential = false;
  readonly officialPanelURL = "https://aistudio.google.com/apikey";
  readonly defaultRefreshMs = 60_000;
  readonly credentialPrefixes = ["AIza", "AQ."];

  supports(providerID: string): boolean {
    return providerID === "google";
  }

  async fetch(context: AdapterContext): Promise<AdapterOutcome> {
    const nowIso = context.now.toISOString();
    const limits: QuotaLimit[] = [];
    const facts: AccountFact[] = [];
    const notes: string[] = [
      "O Google AI Studio não expõe a cota restante por um endpoint oficial compatível. O app não inventa percentuais de cota.",
      "Configure limites manuais com os valores exibidos no console do Google. O uso será calculado a partir dos eventos reais observados no OpenCode e rotulado como estimativa local.",
    ];
    const since = new Date(context.now.getTime() - 7 * 86_400_000).toISOString();
    const events = context.db.listHeaderEvents("google", since, 200);
    const quotaErrors = events.filter((event) => event.status === 429);
    facts.push(
      fact({
        key: "google:quota-errors",
        label: "Erros 429 observados (7 dias)",
        value: quotaErrors.length,
        unit: "count",
        detail: quotaErrors[0] ? `Último em ${quotaErrors[0].at}.` : "Nenhum erro 429 capturado.",
        reliability: "header",
        source: "Coletor local de cabeçalhos",
        observedAt: nowIso,
      }),
    );
    facts.push(
      fact({
        key: "google:console",
        label: "Console oficial",
        value: "console.cloud.google.com/apis/dashboard",
        detail: "Consulte as cotas oficiais e o uso por projeto no Google Cloud.",
        reliability: "official",
        source: "Documentação do Google",
        observedAt: nowIso,
      }),
    );
    if (quotaErrors.length > 0) {
      notes.push(`Foram observados ${quotaErrors.length} erro(s) HTTP 429 do Google nos últimos 7 dias. O último ocorreu em ${quotaErrors[0].at}.`);
    }
    if (!context.credential) {
      notes.push("Nenhuma credencial do Google está vinculada ao cofre. Isso não impede configurar limites manuais.");
    }
    return {
      limits,
      accountFacts: facts,
      freeModelIDs: [],
      reliability: "unavailable",
      notes,
      cacheMs: 60_000,
      credentialValid: null,
    };
  }

  async testCredential(context: AdapterContext): Promise<CredentialTestResult> {
    if (!context.credential) return { ok: false, message: "Nenhuma credencial vinculada." };
    try {
      const response = await fetchJson<{ models?: unknown[] }>(MODELS_URL, {
        headers: { "x-goog-api-key": context.credential },
        providerID: context.providerID,
        source: "GET /v1beta/models",
        timeoutMs: 12_000,
      });
      return {
        ok: true,
        message: "Credencial aceita pelo Google AI Studio. Nenhuma cota de geração foi consumida por esta verificação explícita.",
        details: {
          models: Array.isArray(response.data.models) ? response.data.models.length : null,
          quota_headers_present: Object.keys(response.headers).some((key) => key.includes("quota") || key.includes("rate")) ? "sim" : "não",
        },
      };
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
  }
}
