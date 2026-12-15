import { describe, expect, it } from "vitest";
import { CatalogService, KNOWN_PROVIDER_NAMES } from "../src/main/services/catalog";
import type { AppDatabase, CatalogModelRow, CatalogProviderRow } from "../src/main/lib/database";
import type { Logger } from "../src/main/lib/logger";
import type { OpenCodeClient, OpenCodeModelInfo, OpenCodeProviderInfo } from "../src/main/services/opencode-client";

const logger = { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined } as unknown as Logger;

class FakeCatalogDb {
  providers: CatalogProviderRow[] = [];
  models: CatalogModelRow[] = [];
  state = new Map<string, string>();

  listCatalogProviders(): CatalogProviderRow[] {
    return this.providers;
  }
  listCatalogModels(providerID?: string): CatalogModelRow[] {
    return providerID ? this.models.filter((row) => row.provider_id === providerID) : this.models;
  }
  replaceCatalogProviders(rows: Array<Omit<CatalogProviderRow, "updated_at">>): void {
    this.providers = rows.map((row) => ({ ...row, updated_at: new Date().toISOString() }));
  }
  replaceCatalogModels(providerID: string, rows: Array<Omit<CatalogModelRow, "updated_at" | "provider_id">>): void {
    this.models = this.models.filter((row) => row.provider_id !== providerID);
    this.models.push(...rows.map((row) => ({ ...row, provider_id: providerID, updated_at: new Date().toISOString() })));
  }
  getState(key: string): string | null {
    return this.state.get(key) ?? null;
  }
  setState(key: string, value: string | number | null): void {
    this.state.set(key, value === null ? "" : String(value));
  }
}

function fakeClient(providers: OpenCodeProviderInfo[], models: OpenCodeModelInfo[]): OpenCodeClient {
  return {
    listProviders: async () => providers,
    listModels: async () => models,
  } as unknown as OpenCodeClient;
}

function model(overrides: Partial<OpenCodeModelInfo>): OpenCodeModelInfo {
  return {
    id: "m",
    modelID: "m",
    providerID: "orcarouter",
    name: "Modelo",
    ...overrides,
  };
}

describe("CatalogService — catálogo real do OpenCode", () => {
  it("deduplica modelos com o mesmo providerID/modelID mantendo o primeiro", async () => {
    const db = new FakeCatalogDb();
    const service = new CatalogService(db as unknown as AppDatabase, logger);
    const result = await service.refresh(
      fakeClient(
        [{ id: "orcarouter", name: "OrcaRouter", activation: "auto" }],
        [
          model({ id: "openai/gpt-5.5", modelID: "openai/gpt-5.5", name: "GPT-5.5" }),
          model({ id: "openai/gpt-5.5-fast", modelID: "openai/gpt-5.5", name: "GPT-5.5 Fast" }),
          model({ id: "deepseek", modelID: "deepseek-v4", name: "DeepSeek V4" }),
        ],
      ),
    );

    expect(result.error).toBeNull();
    expect(result.models).toBe(2);
    const models = service.listModels("orcarouter");
    expect(models).toHaveLength(2);
    expect(models.find((item) => item.modelID === "openai/gpt-5.5")?.name).toBe("GPT-5.5");
    expect(service.getModelName("orcarouter", "openai/gpt-5.5")).toBe("GPT-5.5");
  });

  it("normaliza provedores e preserva nomes conhecidos", async () => {
    const db = new FakeCatalogDb();
    const service = new CatalogService(db as unknown as AppDatabase, logger);
    await service.refresh(
      fakeClient(
        [
          { id: "groq", name: "Groq", activation: "enabled" },
          { id: "google", name: "", activation: "disabled", settings: { baseURL: "https://generativelanguage.googleapis.com" } },
        ],
        [],
      ),
    );
    expect(service.getProviderName("groq")).toBe("Groq");
    expect(service.getProviderName("google")).toBe(KNOWN_PROVIDER_NAMES.google);
    expect(service.getProviderName("google")?.length ?? 0).toBeGreaterThan(0);
    expect(service.getProvider("google")?.baseURL).toBe("https://generativelanguage.googleapis.com");
    expect(service.getProvider("google")?.activation).toBe("disabled");
    expect(service.getProviderName("desconhecido")).toBe("desconhecido");
  });

  it("carrega o catálogo salvo após reinício", async () => {
    const db = new FakeCatalogDb();
    const first = new CatalogService(db as unknown as AppDatabase, logger);
    await first.refresh(fakeClient([{ id: "groq", name: "Groq", activation: "auto" }], [model({ providerID: "groq", modelID: "llama", name: "Llama" })]));

    const second = new CatalogService(db as unknown as AppDatabase, logger);
    expect(second.providerCount()).toBe(1);
    expect(second.modelCount()).toBe(1);
    expect(second.getModelName("groq", "llama")).toBe("Llama");
    expect(second.getLastRefreshAt()).not.toBeNull();
  });
});