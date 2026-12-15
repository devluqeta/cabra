import type { ModelSummary, ProviderSummary } from "../../shared/types";
import type { AppDatabase, CatalogModelRow, CatalogProviderRow } from "../lib/database";
import type { Logger } from "../lib/logger";
import type { OpenCodeClient, OpenCodeModelInfo, OpenCodeProviderInfo } from "./opencode-client";
import { safeErrorMessage } from "../lib/errors";

export interface CatalogModel {
  providerID: string;
  modelID: string;
  name: string;
  family: string;
  status: ModelSummary["status"];
  enabled: boolean;
  contextLimit?: number;
  outputLimit?: number;
  costInput?: number;
  costOutput?: number;
}

export interface CatalogProvider {
  id: string;
  name: string;
  integrationID?: string;
  package?: string;
  baseURL?: string;
  activation: ProviderSummary["activation"];
}

export const KNOWN_PROVIDER_NAMES: Record<string, string> = {
  opencode: "OpenCode API",
  openrouter: "OpenRouter",
  tokenharbor: "Token Harbor",
  groq: "Groq",
  google: "Google AI Studio",
  nvidia: "NVIDIA",
  orcarouter: "OrcaRouter",
  zro: "Zro",
  freellmapi: "FreeLLMAPI",
};

const KNOWN_ADAPTER_PROVIDERS = ["openrouter", "tokenharbor", "groq", "google", "opencode"];

export class CatalogService {
  private providers = new Map<string, CatalogProvider>();
  private modelsByProvider = new Map<string, Map<string, CatalogModel>>();
  private lastRefreshAt: string | null = null;
  private lastError: string | null = null;

  constructor(
    private readonly db: AppDatabase,
    private readonly logger: Logger,
  ) {
    this.loadFromCache();
  }

  getLastRefreshAt(): string | null {
    return this.lastRefreshAt;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  loadFromCache(): void {
    this.providers.clear();
    this.modelsByProvider.clear();
    for (const row of this.db.listCatalogProviders()) this.providers.set(row.id, mapProviderRow(row));
    for (const row of this.db.listCatalogModels()) {
      const map = this.modelsByProvider.get(row.provider_id) ?? new Map<string, CatalogModel>();
      map.set(row.model_id, mapModelRow(row));
      this.modelsByProvider.set(row.provider_id, map);
    }
    this.lastRefreshAt = this.db.getState("catalog.last-refresh");
  }

  async refresh(client: OpenCodeClient): Promise<{ providers: number; models: number; error: string | null }> {
    try {
      const [rawProviders, rawModels] = await Promise.all([client.listProviders(), client.listModels()]);
      const providers = rawProviders.map(normalizeProvider).filter((provider): provider is CatalogProvider => Boolean(provider));
      const models = rawModels.map(normalizeModel).filter((model): model is CatalogModel => Boolean(model));

      this.db.replaceCatalogProviders(
        providers.map((provider) => ({
          id: provider.id,
          name: provider.name,
          integration_id: provider.integrationID ?? null,
          package: provider.package ?? null,
          base_url: provider.baseURL ?? null,
          activation: provider.activation === "observed" ? "auto" : provider.activation,
        })),
      );
      const byProvider = new Map<string, CatalogModel[]>();
      const seen = new Set<string>();
      for (const model of models) {
        const key = `${model.providerID}\u0000${model.modelID}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const list = byProvider.get(model.providerID) ?? [];
        list.push(model);
        byProvider.set(model.providerID, list);
      }
      for (const provider of providers) {
        this.db.replaceCatalogModels(
          provider.id,
          (byProvider.get(provider.id) ?? []).map((model) => ({
            model_id: model.modelID,
            name: model.name,
            family: model.family ?? null,
            status: model.status === "observed" ? "active" : model.status,
            enabled: model.enabled ? 1 : 0,
            context_limit: model.contextLimit ?? null,
            output_limit: model.outputLimit ?? null,
            cost_input: model.costInput ?? null,
            cost_output: model.costOutput ?? null,
          })),
        );
      }
      const at = new Date().toISOString();
      this.db.setState("catalog.last-refresh", at);
      this.lastRefreshAt = at;
      this.lastError = null;
      this.loadFromCache();
      this.logger.info("Catálogo do OpenCode atualizado", { providers: providers.length, models: models.length });
      return { providers: providers.length, models: this.modelCount(), error: null };
    } catch (error) {
      this.lastError = safeErrorMessage(error);
      this.logger.warn("Falha ao atualizar catálogo do OpenCode", { error: this.lastError });
      return { providers: this.providers.size, models: this.modelCount(), error: this.lastError };
    }
  }

  knownProviderIDs(observedProviderIDs: string[], genericProviderIDs: string[]): string[] {
    return [
      ...new Set([
        ...KNOWN_ADAPTER_PROVIDERS,
        ...this.providers.keys(),
        ...observedProviderIDs,
        ...genericProviderIDs,
      ]),
    ];
  }

  getProvider(id: string): CatalogProvider | null {
    return this.providers.get(id) ?? null;
  }

  listProvidersForSelection(): CatalogProvider[] {
    return [...this.providers.values()];
  }

  getProviderName(id: string): string {
    return this.providers.get(id)?.name ?? KNOWN_PROVIDER_NAMES[id] ?? id;
  }

  listModels(providerID: string): CatalogModel[] {
    return [...(this.modelsByProvider.get(providerID)?.values() ?? [])];
  }

  getModel(providerID: string, modelID: string): CatalogModel | null {
    return this.modelsByProvider.get(providerID)?.get(modelID) ?? null;
  }

  getModelName(providerID: string, modelID: string): string {
    return this.modelsByProvider.get(providerID)?.get(modelID)?.name ?? modelID;
  }

  modelCount(): number {
    let count = 0;
    for (const models of this.modelsByProvider.values()) count += models.size;
    return count;
  }

  providerCount(): number {
    return this.providers.size;
  }

  allModels(): CatalogModel[] {
    const out: CatalogModel[] = [];
    for (const models of this.modelsByProvider.values()) out.push(...models.values());
    return out;
  }
}

function normalizeProvider(raw: OpenCodeProviderInfo): CatalogProvider | null {
  if (!raw || typeof raw.id !== "string" || !raw.id) return null;
  const baseURL = raw.settings && typeof raw.settings.baseURL === "string" ? raw.settings.baseURL : undefined;
  return {
    id: raw.id,
    name: typeof raw.name === "string" && raw.name ? raw.name : KNOWN_PROVIDER_NAMES[raw.id] ?? raw.id,
    integrationID: typeof raw.integrationID === "string" ? raw.integrationID : undefined,
    package: typeof raw.package === "string" ? raw.package : undefined,
    baseURL,
    activation: raw.activation === "enabled" || raw.activation === "disabled" ? raw.activation : "auto",
  };
}

function normalizeModel(raw: OpenCodeModelInfo): CatalogModel | null {
  if (!raw || typeof raw.providerID !== "string" || typeof raw.modelID !== "string" || !raw.providerID || !raw.modelID) return null;
  const firstCost = Array.isArray(raw.cost) ? raw.cost[0] : undefined;
  return {
    providerID: raw.providerID,
    modelID: raw.modelID,
    name: typeof raw.name === "string" && raw.name ? raw.name : raw.modelID,
    family: typeof raw.family === "string" ? raw.family : "",
    status: raw.status === "alpha" || raw.status === "beta" || raw.status === "deprecated" ? raw.status : "active",
    enabled: raw.enabled !== false,
    contextLimit: raw.limit && Number.isFinite(raw.limit.context) ? raw.limit.context : undefined,
    outputLimit: raw.limit && Number.isFinite(raw.limit.output) ? raw.limit.output : undefined,
    costInput: firstCost && Number.isFinite(firstCost.input) ? firstCost.input : undefined,
    costOutput: firstCost && Number.isFinite(firstCost.output) ? firstCost.output : undefined,
  };
}

function mapProviderRow(row: CatalogProviderRow): CatalogProvider {
  return {
    id: row.id,
    name: row.name,
    integrationID: row.integration_id ?? undefined,
    package: row.package ?? undefined,
    baseURL: row.base_url ?? undefined,
    activation: row.activation === "enabled" || row.activation === "disabled" ? row.activation : "auto",
  };
}

function mapModelRow(row: CatalogModelRow): CatalogModel {
  return {
    providerID: row.provider_id,
    modelID: row.model_id,
    name: row.name,
    family: row.family ?? "",
    status: row.status === "alpha" || row.status === "beta" || row.status === "deprecated" ? row.status : "active",
    enabled: Boolean(row.enabled),
    contextLimit: row.context_limit ?? undefined,
    outputLimit: row.output_limit ?? undefined,
    costInput: row.cost_input ?? undefined,
    costOutput: row.cost_output ?? undefined,
  };
}
