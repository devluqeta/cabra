import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppSettings, GenericAdapterConfig } from "../src/shared/types";
import { DEFAULT_SETTINGS } from "../src/main/services/settings";
import type { AppDatabase, HeaderEventRow } from "../src/main/lib/database";
import type { Logger } from "../src/main/lib/logger";
import type { AdapterContext } from "../src/main/services/adapters/types";
import { OpenRouterAdapter } from "../src/main/services/adapters/openrouter";
import { TokenHarborAdapter } from "../src/main/services/adapters/tokenharbor";
import { GroqAdapter } from "../src/main/services/adapters/groq";
import { GoogleAdapter } from "../src/main/services/adapters/google";
import { GenericAdapter } from "../src/main/services/adapters/generic";

const NOW = new Date("2026-12-15T12:00:00.000Z");

const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

function headerEvent(overrides: Partial<HeaderEventRow>): HeaderEventRow {
  return {
    id: 1,
    at: new Date(NOW.getTime() - 5_000).toISOString(),
    provider_id: "groq",
    model_id: "llama-3.3-70b",
    status: 200,
    headers: JSON.stringify({
      "x-ratelimit-limit-requests": "20",
      "x-ratelimit-remaining-requests": "5",
      "x-ratelimit-reset-requests": "2m",
      "x-ratelimit-limit-tokens": "6000",
      "x-ratelimit-remaining-tokens": "1000",
      "x-ratelimit-reset-tokens": "2m",
    }),
    kind: "chat",
    ...overrides,
  };
}

function fakeDb(events: HeaderEventRow[] = []): AppDatabase {
  return {
    listHeaderEvents: () => events,
    getHeaderEventCount: () => events.length,
  } as unknown as AppDatabase;
}

function context(overrides: Partial<AdapterContext> = {}): AdapterContext {
  const settings: AppSettings = structuredClone(DEFAULT_SETTINGS);
  return {
    providerID: "openrouter",
    providerName: "OpenRouter",
    credential: "sk-or-test-secret",
    now: NOW,
    settings,
    db: fakeDb(),
    logger,
    opencodeClient: null,
    getCredential: () => null,
    ...overrides,
  };
}

function mockFetch(payload: unknown, options: { status?: number; headers?: Record<string, string> } = {}) {
  const fn = vi.fn(async () => {
    return new Response(JSON.stringify(payload), {
      status: options.status ?? 200,
      headers: { "content-type": "application/json", ...(options.headers ?? {}) },
    });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("OpenRouter — endpoint oficial /api/v1/key", () => {
  it("mapeia cota diária gratuita compartilhada e fatos oficiais", async () => {
    const fetchMock = mockFetch({
      data: {
        label: "conta-teste",
        usage: 0.002,
        usage_daily: 0.0001,
        usage_weekly: 0.001,
        usage_monthly: 0.00150345,
        is_free_tier: true,
        free_model_daily_requests: { used: 0, limit: 50, remaining: 50 },
        rate_limit: { requests: -1 },
      },
    });

    const result = await new OpenRouterAdapter().fetch(context());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe("https://openrouter.ai/api/v1/key");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-or-test-secret");

    expect(result.limits).toHaveLength(1);
    const daily = result.limits[0];
    expect(daily.key).toBe("openrouter:free-models-daily");
    expect(daily.type).toBe("RPD");
    expect(daily.scope).toBe("shared");
    expect(daily.shared).toBe(true);
    expect(daily.total).toBe(50);
    expect(daily.used).toBe(0);
    expect(daily.remaining).toBe(50);
    expect(daily.percentUsed).toBe(0);
    expect(daily.reliability).toBe("official");
    expect(daily.resetAt).toBeUndefined();
    expect(daily.resetSource).toBe("unknown");
    expect(daily.notes).toContain("não presumido");

    expect(result.accountFacts.find((fact) => fact.key === "openrouter:usage-monthly")?.value).toBe("0.00150345");
    expect(result.accountFacts.find((fact) => fact.key === "openrouter:free-tier")?.value).toBe("Sim");
    expect(result.isFreeTier).toBe(true);
    expect(result.reliability).toBe("official");
  });

  it("não cria percentual quando a API responde apenas com uso", async () => {
    mockFetch({ data: { usage_monthly: 1.5, is_free_tier: false } });
    const result = await new OpenRouterAdapter().fetch(context());
    expect(result.limits).toEqual([]);
    expect(result.accountFacts.some((fact) => fact.key === "openrouter:usage-monthly")).toBe(true);
    expect(result.notes.join(" ")).toContain("não informou limites");
  });

  it("exige credencial sem fazer chamada externa", async () => {
    const fetchMock = mockFetch({});
    await expect(new OpenRouterAdapter().fetch(context({ credential: null }))).rejects.toThrow("Credencial não vinculada");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Token Harbor — cota gratuita compartilhada", () => {
  it("exibe um único medidor compartilhado com used_pct e fim de período exatos", async () => {
    const fetchMock = mockFetch(
      {
        plan_name: "Free",
        models: ["deepseek-v4-flash", "mimo-v2.6-flash", "mimo-v2.5", "deepseek-v4.1-flash"],
        models_enabled: true,
        on_plan: true,
        req_used: 42,
        unlocked: true,
        used_pct: 100,
        activated: true,
        exhausted: false,
        rpm_limit: 1_000_000,
        plan_used_pct: 100,
        period_started_at: "2026-12-14T17:27:19Z",
        period_ends_at: "2026-12-21T17:27:19Z",
      },
      { headers: { "cache-control": "public, max-age=300" } },
    );

    const result = await new TokenHarborAdapter().fetch(
      context({ providerID: "tokenharbor", providerName: "Token Harbor", credential: "thk_test_secret" }),
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String((fetchMock.mock.calls[0] as unknown as [URL])[0])).toBe("https://tokenharbor.ai/api/cli/free-tier");
    expect(result.limits).toHaveLength(1);
    const limit = result.limits[0];
    expect(limit.key).toBe("tokenharbor:free-shared");
    expect(limit.type).toBe("SHARED");
    expect(limit.total).toBe(100);
    expect(limit.used).toBe(100);
    expect(limit.percentUsed).toBe(100);
    expect(limit.state).toBe("exhausted");
    expect(limit.exhausted).toBe(false);
    expect(limit.resetAt).toBe("2026-12-21T17:27:19.000Z");
    expect(limit.resetSource).toBe("api");
    expect(limit.notes).toContain("exhausted=false");
    expect(result.freeModelIDs).toHaveLength(4);
    expect(result.freeModelIDs).toContain("deepseek-v4.1-flash");
    expect(result.cacheMs).toBe(300_000);
    expect(result.accountFacts.find((fact) => fact.key === "tokenharbor:free-models")?.detail).toContain("deepseek-v4-flash");
  });
});

describe("Groq — somente cabeçalhos reais, sem requisições artificiais", () => {
  it("cria medidores independentes para requisições e tokens", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await new GroqAdapter().fetch(
      context({
        providerID: "groq",
        providerName: "Groq",
        credential: null,
        db: fakeDb([headerEvent({})]),
      }),
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.limits).toHaveLength(2);
    const requests = result.limits.find((limit) => limit.unit === "requests");
    const tokens = result.limits.find((limit) => limit.unit === "tokens");
    expect(requests?.type).toBe("RPM");
    expect(requests?.total).toBe(20);
    expect(requests?.used).toBe(15);
    expect(requests?.remaining).toBe(5);
    expect(requests?.percentUsed).toBe(75);
    expect(requests?.reliability).toBe("header");
    expect(requests?.resetSource).toBe("header");
    expect(requests?.resetAt).toBe(new Date(NOW.getTime() - 5_000 + 120_000).toISOString());
    expect(tokens?.type).toBe("TPM");
    expect(tokens?.percentUsed).toBeCloseTo(83.333, 2);
    expect(tokens?.key).not.toBe(requests?.key);
    expect(result.reliability).toBe("header");
    expect(result.notes.join(" ")).toContain("Nenhuma requisição artificial");
  });

  it("marca indisponível quando não há cabeçalho recente", async () => {
    const result = await new GroqAdapter().fetch(
      context({
        providerID: "groq",
        providerName: "Groq",
        credential: null,
        db: fakeDb([
          headerEvent({
            at: new Date(NOW.getTime() - 20 * 60_000).toISOString(),
            headers: JSON.stringify({
              "x-ratelimit-limit-requests": "20",
              "x-ratelimit-remaining-requests": "5",
            }),
          }),
        ]),
      }),
    );
    expect(result.limits).toEqual([]);
    expect(result.reliability).toBe("unavailable");
    expect(result.notes.join(" ")).toContain("não dispara requisições artificiais");
  });
});

describe("Google AI Studio — uso observado + erros 429, sem cota inventada", () => {
  it("reporta ausência de endpoint de cota e conta erros reais", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await new GoogleAdapter().fetch(
      context({
        providerID: "google",
        providerName: "Google AI Studio",
        credential: null,
        db: fakeDb([
          headerEvent({ provider_id: "google", model_id: "gemini-2.5-pro", status: 429, headers: "{}" }),
        ]),
      }),
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.limits).toEqual([]);
    expect(result.reliability).toBe("unavailable");
    expect(result.accountFacts.find((fact) => fact.key === "google:quota-errors")?.value).toBe("1");
    expect(result.notes.join(" ")).toContain("não inventa percentuais");
  });
});

describe("Adaptador genérico — mapeamento de endpoint real", () => {
  const config: GenericAdapterConfig = {
    id: "ga_test",
    providerID: "custom",
    providerName: "Custom",
    enabled: true,
    endpoint: "https://api.example.com/v1/quota",
    method: "GET",
    authType: "none",
    limitType: "RPD",
    unit: "requests",
    scope: "provider",
    label: "Cota diária",
    paths: { used: "data.used", total: "data.total", resetAt: "data.reset_at" },
    resetRule: "api",
    resetTimezone: "America/Sao_Paulo",
    refreshMs: 120_000,
    shared: false,
    reliability: "manual",
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
  };

  function genericContext(settings: AppSettings): AdapterContext {
    return context({ providerID: "custom", providerName: "Custom", credential: null, settings });
  }

  it("mapeia usado, total e reset exatamente como retornados", async () => {
    mockFetch({ data: { used: 30, total: 120, reset_at: "2026-12-20T00:00:00Z" } });
    const settings = { ...structuredClone(DEFAULT_SETTINGS), genericAdapters: [config] };
    const result = await new GenericAdapter().fetch(genericContext(settings));

    expect(result.limits).toHaveLength(1);
    const limit = result.limits[0];
    expect(limit.total).toBe(120);
    expect(limit.used).toBe(30);
    expect(limit.remaining).toBe(90);
    expect(limit.percentUsed).toBe(25);
    expect(limit.resetAt).toBe("2026-12-20T00:00:00.000Z");
    expect(limit.resetSource).toBe("api");
    expect(limit.reliability).toBe("manual");
    expect(limit.source).toContain("api.example.com/v1/quota");
    expect(result.reliability).toBe("manual");
    expect(result.accountFacts.find((fact) => fact.key === "generic:ga_test:percent")?.value).toBe("25.0%");
  });

  it("não inventa valor quando os campos mapeados não existem", async () => {
    mockFetch({ data: {} });
    const settings = { ...structuredClone(DEFAULT_SETTINGS), genericAdapters: [config] };
    const result = await new GenericAdapter().fetch(genericContext(settings));
    expect(result.limits).toEqual([]);
    expect(result.reliability).toBe("unavailable");
    expect(result.notes.join(" ")).toContain("não contém os campos mapeados");
  });
});