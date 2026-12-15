import type { AccountFact, CredentialTestResult, QuotaLimit } from "../../../shared/types";
import { makeQuotaLimit } from "../../../shared/quota";
import type { AdapterContext, AdapterOutcome, ProviderAdapter } from "./types";
import { fact, numberValue, textValue } from "./utils";

export class OpenCodeAdapter implements ProviderAdapter {
  readonly id = "opencode" as const;
  readonly name = "OpenCode API";
  readonly requiresCredential = false;
  readonly officialPanelURL = "https://opencode.ai/console";
  readonly defaultRefreshMs = 60_000;

  supports(providerID: string): boolean {
    return providerID === "opencode";
  }

  async fetch(context: AdapterContext): Promise<AdapterOutcome> {
    const nowIso = context.now.toISOString();
    const limits: QuotaLimit[] = [];
    const facts: AccountFact[] = [];
    const notes: string[] = [];
    let panel = this.officialPanelURL;
    if (!context.opencodeClient) {
      return {
        limits,
        accountFacts: facts,
        freeModelIDs: [],
        reliability: "unavailable",
        notes: ["OpenCode Desktop não está conectado; limites de workspace indisponíveis."],
        cacheMs: 60_000,
      };
    }
    const data = await context.opencodeClient.getUsageLimits();
    if (data.workspace) {
      if (data.workspace.usageURL) panel = data.workspace.usageURL;
      if (data.workspace.name) {
        facts.push(
          fact({
            key: "opencode:workspace",
            label: "Workspace",
            value: data.workspace.name,
            reliability: "official",
            source: "GET /api/experimental/usage/limits",
            observedAt: nowIso,
          }),
        );
      }
    }
    const go = data.go;
    if (go) {
      const meters: Array<{ key: "rolling" | "weekly" | "monthly"; label: string; type: "CUSTOM" | "WEEKLY" | "MONTHLY" }> = [
        { key: "rolling", label: "Cota OpenCode — janela móvel", type: "CUSTOM" },
        { key: "weekly", label: "Cota OpenCode — semanal", type: "WEEKLY" },
        { key: "monthly", label: "Cota OpenCode — mensal", type: "MONTHLY" },
      ];
      for (const meter of meters) {
        const value = go[meter.key];
        if (!value || !Number.isFinite(value.percent)) continue;
        limits.push(
          makeQuotaLimit({
            key: `opencode:go:${meter.key}`,
            providerID: context.providerID,
            providerName: context.providerName,
            label: meter.label,
            description: "Percentual oficial informado pelo workspace do OpenCode.",
            type: meter.type,
            unit: "percent",
            scope: "shared",
            total: 100,
            used: Math.max(0, value.percent),
            resetAt: value.resetsAt ? new Date(value.resetsAt).toISOString() : undefined,
            resetSource: value.resetsAt ? "api" : "unknown",
            reliability: "official",
            observedAt: nowIso,
            source: "GET /api/experimental/usage/limits — go",
            shared: true,
            exhausted: value.limited || value.percent >= 100,
          }),
        );
      }
    }
    for (const budget of data.budgets ?? []) {
      if (!Number.isFinite(budget.limit) || budget.limit <= 0) continue;
      limits.push(
        makeQuotaLimit({
          key: `opencode:budget:${budget.id}`,
          providerID: context.providerID,
          providerName: context.providerName,
          label: "Orçamento do workspace",
          description: `Orçamento ${budget.shared ? "compartilhado" : budget.scope}; cobertura ${budget.coverage}; por ${budget.per}.`,
          type: "CREDITS",
          unit: "usd",
          scope: budget.shared ? "shared" : "provider",
          total: budget.limit,
          used: Number.isFinite(budget.spent) ? Math.max(0, budget.spent) : undefined,
          resetAt: budget.resetsAt ? new Date(budget.resetsAt).toISOString() : undefined,
          resetSource: budget.resetsAt ? "api" : "unknown",
          reliability: "official",
          observedAt: nowIso,
          source: "GET /api/experimental/usage/limits — budgets",
          shared: Boolean(budget.shared),
          notes: budget.models?.length ? `${budget.models.length} modelo(s) no orçamento.` : undefined,
        }),
      );
    }
    if (limits.length === 0) {
      notes.push("O workspace do OpenCode não retornou orçamentos nem cotas Go. Nenhum percentual foi inventado.");
    }
    notes.push("O OpenCode não expõe as cotas dos provedores externos por essa API; esses provedores são monitorados por seus próprios adaptadores ou pelo uso observado.");
    return {
      limits,
      accountFacts: facts,
      freeModelIDs: [],
      reliability: limits.length ? "official" : "unavailable",
      notes,
      cacheMs: 60_000,
      accountLabel: data.workspace?.name,
    };
  }

  async testCredential(context: AdapterContext): Promise<CredentialTestResult> {
    if (!context.opencodeClient) return { ok: false, message: "OpenCode Desktop não conectado." };
    try {
      const info = await context.opencodeClient.getInfo();
      return { ok: true, message: `API local do OpenCode v${info.version} autenticada.`, details: { version: info.version, pid: info.pid ?? null } };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "Falha ao autenticar." };
    }
  }
}
