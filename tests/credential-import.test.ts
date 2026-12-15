import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppDatabase } from "../src/main/lib/database";
import { SettingsService } from "../src/main/services/settings";
import { CredentialVault, type SecretCipher } from "../src/main/services/vault";
import { AdapterRegistry } from "../src/main/services/adapters/registry";
import { CredentialImportService } from "../src/main/services/credential-import";
import type { OpenCodeClient, OpenCodeCredentialRaw } from "../src/main/services/opencode-client";
import type { OpenCodePaths } from "../src/main/lib/paths";
import type { Logger } from "../src/main/lib/logger";

const cipher: SecretCipher = {
  isAvailable: () => true,
  encrypt: (value: string) => new TextEncoder().encode(`enc:${Buffer.from(value, "utf8").toString("base64")}`),
  decrypt: (value: Uint8Array) =>
    Buffer.from(new TextDecoder().decode(value).replace(/^enc:/, ""), "base64").toString("utf8"),
  backend: () => "TestCipher",
};

const logger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  debug: () => undefined,
} as unknown as Logger;

function fakeClient(credentials: OpenCodeCredentialRaw[]): OpenCodeClient {
  return {
    listCredentials: async () => credentials,
  } as unknown as OpenCodeClient;
}

function credential(over: Partial<OpenCodeCredentialRaw> & { integrationID: string; key: string }): OpenCodeCredentialRaw {
  return {
    id: over.id ?? `${over.integrationID}-id`,
    integrationID: over.integrationID,
    label: over.label ?? over.integrationID,
    active: over.active ?? true,
    value: { type: "api", key: over.key },
  };
}

function fakePaths(authFile: string): OpenCodePaths {
  return {
    homeDir: os.homedir(),
    configDir: path.dirname(authFile),
    serviceFile: path.join(path.dirname(authFile), "service.json"),
    authFile,
    dataDir: path.dirname(authFile),
    databasePath: path.join(path.dirname(authFile), "opencode.db"),
    desktopConfigDir: path.dirname(authFile),
    cliPath: null,
    desktopPath: null,
  };
}

describe("importação automática de credenciais", () => {
  let dir: string;
  let db: AppDatabase;
  let authFile: string;
  let vault: CredentialVault;
  let settings: SettingsService;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "occ-import-"));
    db = new AppDatabase(path.join(dir, "occ.db"));
    settings = new SettingsService(db);
    vault = new CredentialVault(db, cipher);
    authFile = path.join(dir, "auth.json");
  });

  afterEach(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function service(client: OpenCodeClient | null, opts: { withVault?: boolean } = {}) {
    return new CredentialImportService({
      db,
      vault: opts.withVault === false ? new CredentialVault(db, null) : vault,
      settings,
      logger,
      registry: new AdapterRegistry(),
      getClient: () => client,
      paths: fakePaths(authFile),
      catalogCounts: () => ({ providers: 4, models: 48 }),
      recordActivity: () => undefined,
    });
  }

  it("detecta credenciais da API local, mascara e não expõe o segredo", async () => {
    const secret = "sk-or-v1-supersecret-1234567890";
    const scan = await service(fakeClient([credential({ integrationID: "openrouter", key: secret })])).scan();
    expect(scan.counts.detected).toBe(1);
    expect(scan.counts.new).toBe(1);
    expect(scan.credentials[0].providerID).toBe("openrouter");
    expect(scan.credentials[0].importable).toBe(true);
    expect(JSON.stringify(scan)).not.toContain(secret);
    expect(scan.credentials[0].masked).not.toContain("supersecret");
  });

  it("lê auth.json somente para leitura e associa provedores", async () => {
    fs.writeFileSync(
      authFile,
      JSON.stringify({
        groq: { type: "api", key: "gsk_abcdefghijklmnop" },
        anthropic: { type: "api", key: "sk-ant-xxxxxxxxxxxx" },
      }),
      "utf8",
    );
    const scan = await service(null).scan();
    const providers = scan.credentials.map((item) => item.providerID);
    expect(providers).toContain("groq");
    expect(providers).toContain("anthropic");
    const groq = scan.credentials.find((item) => item.providerID === "groq");
    const anthropic = scan.credentials.find((item) => item.providerID === "anthropic");
    expect(groq?.importable).toBe(true);
    expect(anthropic?.importable).toBe(false);
    expect(scan.counts.notImportable).toBe(1);
    // The source file must be untouched.
    const raw = fs.readFileSync(authFile, "utf8");
    expect(JSON.parse(raw).groq.key).toBe("gsk_abcdefghijklmnop");
  });

  it("importa para o cofre DPAPI e não duplica na segunda execução", async () => {
    const secret = "sk-or-v1-supersecret-1234567890";
    const svc = service(fakeClient([credential({ integrationID: "openrouter", key: secret })]));
    const first = await svc.importCredentials();
    expect(first.imported).toBe(1);
    expect(vault.get("openrouter")).toBe(secret);

    const second = await svc.importCredentials();
    expect(second.imported).toBe(0);
    expect(second.unchanged).toBe(1);
    expect(svc.listImported().filter((item) => item.providerID === "openrouter")).toHaveLength(1);
  });

  it("detecta credencial alterada e atualiza o cofre", async () => {
    const original = "sk-or-v1-original-000000000";
    const svc = service(fakeClient([credential({ integrationID: "openrouter", key: original })]));
    await svc.importCredentials();

    const svc2 = service(fakeClient([credential({ integrationID: "openrouter", key: "sk-or-v1-rotated-99999999999" })]));
    const scan = await svc2.scan();
    expect(scan.counts.changed).toBe(1);
    const result = await svc2.importCredentials();
    expect(result.updated).toBe(1);
    expect(vault.get("openrouter")).toBe("sk-or-v1-rotated-99999999999");
  });

  it("não importa provedores sem adaptador de cota", async () => {
    fs.writeFileSync(authFile, JSON.stringify({ anthropic: { type: "api", key: "sk-ant-xxxxxxxxxxxx" } }), "utf8");
    const svc = service(null);
    const result = await svc.importCredentials();
    expect(result.imported).toBe(0);
    expect(result.outcomes[0].status).toBe("skipped");
    expect(vault.get("anthropic")).toBeNull();
  });

  it("não apaga credencial válida quando a origem desaparece", async () => {
    const secret = "sk-or-v1-keepme-1234567890";
    await service(fakeClient([credential({ integrationID: "openrouter", key: secret })])).importCredentials();
    expect(vault.get("openrouter")).toBe(secret);

    // API offline but auth file still readable (any source available).
    fs.writeFileSync(authFile, JSON.stringify({}), "utf8");
    const scan = await service(null).scan();
    expect(scan.counts.removed).toBe(1);
    expect(vault.get("openrouter")).toBe(secret);
  });

  it("falha com segurança quando o cofre não está disponível", async () => {
    const svc = service(fakeClient([credential({ integrationID: "openrouter", key: "sk-or-v1-secret-1234567890" })]), {
      withVault: false,
    });
    const result = await svc.importCredentials();
    expect(result.ok).toBe(false);
    expect(result.imported).toBe(0);
  });

  it("não grava o segredo em texto puro no banco local", async () => {
    const secret = "sk-or-v1-plaintextleak-000000";
    await service(fakeClient([credential({ integrationID: "openrouter", key: secret })])).importCredentials();
    const bytes = fs.readFileSync(db.filePath);
    expect(bytes.includes(Buffer.from(secret, "utf8"))).toBe(false);
  });

  it("checkForNew reporta apenas credenciais importáveis pendentes", async () => {
    fs.writeFileSync(
      authFile,
      JSON.stringify({ groq: { type: "api", key: "gsk_pending-000000000" }, anthropic: { type: "api", key: "sk-ant-ignored-000000" } }),
      "utf8",
    );
    const notice = await service(null).checkForNew();
    expect(notice.newCount).toBe(1);
    expect(notice.credentials.map((item) => item.providerID)).toEqual(["groq"]);
  });
});