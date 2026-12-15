import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deepMerge, DEFAULT_SETTINGS, SettingsService } from "../src/main/services/settings";
import { CredentialVault, maskSecret, type SecretCipher } from "../src/main/services/vault";
import { AppDatabase } from "../src/main/lib/database";
import { assertSafeUrl, parseCacheMaxAge, parseRetryAfterHeader } from "../src/main/lib/http";
import type { AppSettings, DeepPartial, GenericAdapterConfig } from "../src/shared/types";

class FakeSettingsDb {
  private rows = new Map<string, unknown>();
  constructor(initial?: Record<string, unknown>) {
    for (const [key, value] of Object.entries(initial ?? {})) this.rows.set(key, value);
  }
  getSettingRow<T>(key: string, fallback: T): T {
    return this.rows.has(key) ? (this.rows.get(key) as T) : fallback;
  }
  setSettingRow(key: string, value: unknown): void {
    this.rows.set(key, structuredClone(value));
  }
}

function genericConfig(overrides: Partial<GenericAdapterConfig> = {}): GenericAdapterConfig {
  return {
    id: "ga_security",
    providerID: "custom",
    providerName: "Custom",
    enabled: true,
    endpoint: "https://api.example.com/quota",
    method: "GET",
    authType: "bearer",
    limitType: "RPD",
    unit: "requests",
    scope: "provider",
    label: "Cota",
    paths: { used: "data.used", total: "data.total" },
    resetRule: "api",
    resetTimezone: "America/Sao_Paulo",
    refreshMs: 60_000,
    shared: false,
    reliability: "manual",
    createdAt: "2026-12-15T00:00:00.000Z",
    updatedAt: "2026-12-15T00:00:00.000Z",
    ...overrides,
  };
}

describe("proteção contra poluição de protótipo", () => {
  it("ignora __proto__, constructor e prototype em patches", () => {
    const patch = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"x":1}},"theme":"light"}') as DeepPartial<AppSettings>;
    const merged = deepMerge({ ...DEFAULT_SETTINGS }, patch);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty("polluted");
    expect(merged.theme).toBe("light");
  });
});

describe("normalização de configurações", () => {
  it("corrige valores inválidos sem ampliar permissões", () => {
    const db = new FakeSettingsDb({
      "app-settings": {
        theme: "light",
        timezone: "Fuso/Invalido",
        opencode: { pollIntervalMs: 1, manualURL: "x".repeat(900) },
        sync: { openRouterMs: 1, tokenHarborMs: 999_999_999 },
        alerts: { thresholds: [150, -5, 95, 95, 0] },
        privacy: { retentionDays: 99_999 },
        monitoringDisabled: ["a", "a", "b", "", 3],
      },
    });
    const settings = new SettingsService(db as unknown as AppDatabase).get();
    expect(settings.theme).toBe("dark");
    expect(settings.timezone).toBe("America/Sao_Paulo");
    expect(settings.opencode.pollIntervalMs).toBe(10_000);
    expect(settings.opencode.manualURL).toHaveLength(500);
    expect(settings.sync.openRouterMs).toBe(30_000);
    expect(settings.sync.tokenHarborMs).toBe(900_000);
    expect(settings.alerts.thresholds).toEqual([95]);
    expect(settings.privacy.retentionDays).toBe(3650);
    expect(settings.monitoringDisabled).toEqual(["a", "b"]);
    expect(settings.privacy.telemetryEnabled).toBe(false);
  });

  it("mantém ao menos um limiar padrão quando todos são inválidos", () => {
    const db = new FakeSettingsDb();
    const service = new SettingsService(db as unknown as AppDatabase);
    expect(service.update({ alerts: { thresholds: [0, -1, 101] } }).alerts.thresholds).toEqual([50, 70, 80, 90, 95, 100]);
  });

  it("remove cabeçalhos sensíveis de adaptadores genéricos", () => {
    const db = new FakeSettingsDb();
    const service = new SettingsService(db as unknown as AppDatabase);
    const settings = service.update({
      genericAdapters: [
        genericConfig({
          headers: {
            "X-Contract": "abc",
            Authorization: "Bearer leaked",
            "x-api-key": "secret",
            Cookie: "session=1",
            "X-Normal": "ok",
          },
        }),
      ],
    });
    expect(settings.genericAdapters[0].headers).toEqual({ "X-Contract": "abc", "X-Normal": "ok" });
    expect(JSON.stringify(settings.genericAdapters[0])).not.toContain("leaked");
  });

  it("aceita HTTPS e loopback, mas rejeita HTTP externo e credenciais na URL", () => {
    const db = new FakeSettingsDb();
    const service = new SettingsService(db as unknown as AppDatabase);
    const settings = service.update({
      genericAdapters: [
        genericConfig({ id: "https", endpoint: "https://api.example.com/quota" }),
        genericConfig({ id: "local", endpoint: "http://127.0.0.1:8080/quota" }),
        genericConfig({ id: "insecure", endpoint: "http://api.example.com/quota" }),
        genericConfig({ id: "creds", endpoint: "https://user:pass@api.example.com/quota" }),
        genericConfig({ id: "file", endpoint: "file:///etc/passwd" }),
      ],
    });
    expect(settings.genericAdapters.map((config) => config.id)).toEqual(["https", "local"]);
  });
});

describe("cofre de credenciais e privacidade", () => {
  let dir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "occ-vault-"));
    db = new AppDatabase(path.join(dir, "vault.db"));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const cipher: SecretCipher = {
    isAvailable: () => true,
    encrypt: (value: string) => new TextEncoder().encode(`enc:${Buffer.from(value, "utf8").toString("base64")}`),
    decrypt: (value: Uint8Array) =>
      Buffer.from(new TextDecoder().decode(value).replace(/^enc:/, ""), "base64").toString("utf8"),
    backend: () => "TestCipher",
  };

  it("mascara sem expor o valor completo", () => {
    expect(maskSecret("")).toBe("—");
    expect(maskSecret("abc")).toBe("ab••••");
    expect(maskSecret("abcd1234")).toBe("ab••••••");
    const long = maskSecret("sk-or-v1-1234567890abcdef");
    expect(long).toBe("sk-or-••••••••cdef");
    expect(long).not.toContain("1234567890");
  });

  it("grava apenas blob cifrado e retorna metadados mascarados", () => {
    const vault = new CredentialVault(db, cipher);
    const secret = "sk-or-v1-supersecret-1234567890";
    vault.set("openrouter", secret, "Conta principal", "manual");
    expect(vault.get("openrouter")).toBe(secret);
    expect(vault.has("openrouter")).toBe(true);
    const metadata = vault.metadata("openrouter");
    expect(metadata?.masked).not.toContain(secret);
    expect(metadata?.masked).not.toContain("supersecret");
    expect(vault.list()[0].masked).not.toContain(secret);

    const files = fs.readdirSync(dir).map((name) => path.join(dir, name));
    const databaseBytes = Buffer.concat(files.map((file) => fs.readFileSync(file)));
    expect(databaseBytes.includes(Buffer.from(secret, "utf8"))).toBe(false);
    expect(databaseBytes.toString("utf8")).not.toContain(secret);
    expect(databaseBytes.toString("utf8")).not.toContain("supersecret");
  });

  it("não grava nada quando a criptografia do sistema não está disponível", () => {
    const unavailable: SecretCipher = {
      isAvailable: () => false,
      encrypt: () => new Uint8Array(),
      decrypt: () => "",
      backend: () => "off",
    };
    const vault = new CredentialVault(db, unavailable);
    expect(vault.isAvailable()).toBe(false);
    expect(() => vault.set("openrouter", "sk-or-secret-123456", "label", "manual")).toThrow("não está disponível");
    expect(vault.has("openrouter")).toBe(false);
    expect(vault.get("openrouter")).toBeNull();
  });

  it("remove credenciais do cofre", () => {
    const vault = new CredentialVault(db, cipher);
    vault.set("groq", "gsk_1234567890123456", "Groq", "manual");
    expect(vault.remove("groq")).toBe(true);
    expect(vault.has("groq")).toBe(false);
    expect(vault.remove("groq")).toBe(false);
  });

  it("mantém o schema restrito a metadados de telemetria", () => {
    const raw = new DatabaseSync(db.filePath);
    try {
      const usageColumns = (
        raw.prepare("PRAGMA table_info(usage_events)").all() as unknown as Array<{ name: string }>
      ).map((column) => column.name);
      for (const forbidden of ["prompt", "response", "content", "message", "messages", "code", "text", "body"]) {
        expect(usageColumns).not.toContain(forbidden);
      }
      const tables = (raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as unknown as Array<{ name: string }>).map(
        (row) => row.name,
      );
      expect(tables).not.toContain("messages");
      expect(tables).not.toContain("prompts");
      expect(tables).not.toContain("conversations");
      expect(tables).toContain("usage_events");
      expect(tables).toContain("credentials");

      const credentialColumns = (
        raw.prepare("PRAGMA table_info(credentials)").all() as unknown as Array<{ name: string; type: string }>
      );
      expect(credentialColumns.find((column) => column.name === "cipher")?.type).toBe("BLOB");
      expect(credentialColumns.some((column) => column.name === "value" || column.name === "secret")).toBe(false);
    } finally {
      raw.close();
    }
  });
});

describe("validação de URLs e cabeçalhos", () => {
  it("bloqueia HTTP externo, esquemas perigosos e credenciais na URL", () => {
    expect(() => assertSafeUrl("http://api.example.com")).toThrow();
    expect(() => assertSafeUrl("file:///C:/Windows/win.ini")).toThrow();
    expect(() => assertSafeUrl("https://user:pass@api.example.com")).toThrow();
    expect(assertSafeUrl("https://api.example.com/quota").protocol).toBe("https:");
    expect(assertSafeUrl("http://127.0.0.1:8080/quota").hostname).toBe("127.0.0.1");
    expect(assertSafeUrl("http://localhost:11434/api").hostname).toBe("localhost");
  });

  it("interpreta cache-control e retry-after", () => {
    expect(parseCacheMaxAge("public, max-age=120")).toBe(120_000);
    expect(parseCacheMaxAge("no-store")).toBeUndefined();
    expect(parseRetryAfterHeader("3")).toBe(3_000);
    expect(parseRetryAfterHeader(undefined)).toBeUndefined();
  });
});