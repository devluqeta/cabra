import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { PluginStatus } from "../../shared/types";
import type { AppDatabase } from "../lib/database";
import { safeErrorMessage } from "../lib/errors";
import type { Logger } from "../lib/logger";

const TOKEN_KEY = "plugin.telemetry-token";
const REQUIRES_RESTART_KEY = "plugin.requires-restart";
const LAST_TELEMETRY_KEY = "plugin.last-telemetry";
const COUNT_KEY = "plugin.telemetry-count";
const PORT = 41917;
const PLUGIN_DIR_NAME = "opencode-control-center";
const MARKER = "// OpenCode Control Center — optional telemetry plugin";
const MAX_BODY = 64 * 1024;

export interface PluginManagerDeps {
  db: AppDatabase;
  openCodeConfigDir: string;
  logger: Logger;
  onChange: (reason: string) => void;
  recordActivity?: (input: { providerID: string; at: string; status: number; retryAfter?: string }) => void;
}

export class PluginManager {
  private server: http.Server | null = null;
  private port: number | null = null;
  private error: string | null = null;

  constructor(private readonly deps: PluginManagerDeps) {}

  get pluginDir(): string {
    return path.join(this.deps.openCodeConfigDir, "plugins", PLUGIN_DIR_NAME);
  }

  get pluginFile(): string {
    return path.join(this.pluginDir, "index.ts");
  }

  findConfigPath(): string | null {
    for (const name of ["opencode.json", "opencode.jsonc", "config.json"]) {
      const candidate = path.join(this.deps.openCodeConfigDir, name);
      if (fs.existsSync(candidate)) return candidate;
    }
    return path.join(this.deps.openCodeConfigDir, "opencode.json");
  }

  getStatus(): PluginStatus {
    const configPath = this.findConfigPath();
    const fileExists = fs.existsSync(this.pluginFile);
    let enabled = false;
    let configError: string | null = null;
    try {
      const config = configPath ? this.readConfig(configPath) : null;
      enabled = Boolean(config && this.hasPluginEntry(config));
    } catch (error) {
      configError = safeErrorMessage(error);
    }
    const token = this.deps.db.getState(TOKEN_KEY);
    return {
      installed: fileExists && enabled,
      enabled,
      path: fileExists ? this.pluginFile : null,
      configPath,
      pluginVersion: fileExists ? "1.0.0" : null,
      telemetryPort: this.server && this.port ? this.port : null,
      telemetryTokenPresent: Boolean(token),
      lastTelemetryAt: this.deps.db.getState(LAST_TELEMETRY_KEY),
      telemetryCount: Number(this.deps.db.getState(COUNT_KEY) ?? 0) || 0,
      headersCaptured: this.deps.db.getHeaderEventCount(),
      error: this.error ?? configError,
      requiresRestart: this.deps.db.getState(REQUIRES_RESTART_KEY) === "1",
    };
  }

  async startTelemetryServer(): Promise<void> {
    if (this.server) return;
    const token = this.deps.db.getState(TOKEN_KEY);
    if (!token) return;
    await new Promise<void>((resolve) => {
      const server = http.createServer((req, res) => this.handleRequest(req, res));
      server.on("error", (error) => {
        this.error = `Servidor de telemetria local indisponível: ${safeErrorMessage(error)}`;
        this.deps.logger.warn("Servidor de telemetria falhou", { error: this.error });
        this.server = null;
        this.port = null;
        resolve();
      });
      server.listen(PORT, "127.0.0.1", () => {
        this.server = server;
        this.port = PORT;
        this.error = null;
        this.deps.logger.info("Servidor de telemetria local ativo", { port: PORT });
        resolve();
      });
    });
  }

  stopTelemetryServer(): void {
    if (!this.server) return;
    this.server.close();
    this.server = null;
    this.port = null;
  }

  install(): { ok: boolean; message: string } {
    try {
      fs.mkdirSync(this.pluginDir, { recursive: true });
      if (fs.existsSync(this.pluginFile)) {
        const existing = fs.readFileSync(this.pluginFile, "utf8");
        if (!existing.includes(MARKER)) {
          return { ok: false, message: "Já existe um plugin diferente com o mesmo nome. Nada foi alterado." };
        }
      }
      const token = this.deps.db.getState(TOKEN_KEY) ?? crypto.randomBytes(32).toString("hex");
      this.deps.db.setState(TOKEN_KEY, token);
      const configPath = this.findConfigPath()!;
      const config = fs.existsSync(configPath)
        ? this.readConfig(configPath)
        : ({ $schema: "https://opencode.ai/config.json" } as Record<string, unknown>);
      this.backupConfig(configPath);
      fs.writeFileSync(this.pluginFile, PLUGIN_SOURCE.replace("__OCC_TOKEN__", token), { encoding: "utf8", mode: 0o600 });
      this.upsertPluginEntry(config);
      fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
      this.deps.db.setState(REQUIRES_RESTART_KEY, "1");
      void this.startTelemetryServer();
      this.deps.onChange("plugin-installed");
      this.deps.logger.info("Plugin opcional instalado", { configPath, plugin: this.pluginFile });
      return {
        ok: true,
        message:
          "Plugin opcional instalado. Reinicie o OpenCode Desktop para ativar a captura de cabeçalhos reais. Nenhuma configuração de provedor foi alterada.",
      };
    } catch (error) {
      const message = `Não foi possível instalar o plugin opcional: ${safeErrorMessage(error)}`;
      this.deps.logger.warn("Falha ao instalar plugin", { error: message });
      return { ok: false, message };
    }
  }

  remove(): { ok: boolean; message: string } {
    try {
      const configPath = this.findConfigPath();
      if (configPath && fs.existsSync(configPath)) {
        const config = this.readConfig(configPath);
        if (this.hasPluginEntry(config)) {
          this.backupConfig(configPath);
          config.plugins = (Array.isArray(config.plugins) ? config.plugins : []).filter((entry) => !this.matchesEntry(entry));
          fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
        }
      }
      if (fs.existsSync(this.pluginFile)) {
        const content = fs.readFileSync(this.pluginFile, "utf8");
        if (content.includes(MARKER)) {
          fs.rmSync(this.pluginDir, { recursive: true, force: true });
        }
      }
      this.deps.db.setState(TOKEN_KEY, null);
      this.deps.db.setState(REQUIRES_RESTART_KEY, "1");
      this.stopTelemetryServer();
      this.deps.onChange("plugin-removed");
      return {
        ok: true,
        message: "Plugin opcional removido. Reinicie o OpenCode Desktop para descarregá-lo. Nenhum provedor foi alterado.",
      };
    } catch (error) {
      return { ok: false, message: `Não foi possível remover o plugin: ${safeErrorMessage(error)}` };
    }
  }

  private readConfig(file: string): Record<string, unknown> {
    const raw = fs.readFileSync(file, "utf8");
    const stripped = raw.replace(/^\uFEFF/, "").replace(/^\s*\/\/.*$/gm, "").trim();
    if (!stripped) return { $schema: "https://opencode.ai/config.json" };
    let parsed: unknown;
    try {
      parsed = JSON.parse(stripped);
    } catch {
      throw new Error(
        `O arquivo ${path.basename(file)} contém comentários ou formato JSONC não suportado para edição automática. O plugin não foi instalado para não danificar sua configuração.`,
      );
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("A configuração do OpenCode não é um objeto JSON válido.");
    }
    return parsed as Record<string, unknown>;
  }

  private backupConfig(configPath: string): void {
    if (!fs.existsSync(configPath)) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    fs.copyFileSync(configPath, `${configPath}.occ-backup-${stamp}`);
  }

  private hasPluginEntry(config: Record<string, unknown>): boolean {
    return Array.isArray(config.plugins) && config.plugins.some((entry) => this.matchesEntry(entry));
  }

  private matchesEntry(entry: unknown): boolean {
    if (typeof entry === "string") return entry.includes(PLUGIN_DIR_NAME);
    if (!entry || typeof entry !== "object") return false;
    const packageValue = (entry as Record<string, unknown>).package;
    return typeof packageValue === "string" && packageValue.includes(PLUGIN_DIR_NAME);
  }

  private upsertPluginEntry(config: Record<string, unknown>): void {
    const plugins = Array.isArray(config.plugins) ? (config.plugins as unknown[]) : [];
    config.plugins = [...plugins.filter((entry) => !this.matchesEntry(entry)), { package: `./plugins/${PLUGIN_DIR_NAME}` }];
  }

  private handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    const respond = (status: number) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(status === 204 ? undefined : JSON.stringify({ ok: status < 300 }));
    };
    if (req.method !== "POST" || req.url !== "/telemetry") {
      respond(404);
      return;
    }
    const token = this.deps.db.getState(TOKEN_KEY);
    if (!token || !validToken(req.headers["x-occ-token"], token)) {
      respond(401);
      return;
    }
    const declared = Number(req.headers["content-length"] ?? 0);
    if (Number.isFinite(declared) && declared > MAX_BODY) {
      respond(413);
      req.destroy();
      return;
    }
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        req.destroy();
        if (!res.headersSent) respond(413);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (res.headersSent) return;
      try {
        this.processPayload(JSON.parse(Buffer.concat(chunks).toString("utf8")));
        respond(204);
      } catch {
        respond(204);
      }
    });
    req.on("error", () => {
      if (!res.headersSent) respond(204);
    });
  }

  private processPayload(payload: unknown): void {
    if (!payload || typeof payload !== "object") return;
    const record = payload as Record<string, unknown>;
    if (record.v !== 1) return;
    const providerID = record.providerID === "groq" || record.providerID === "google" ? record.providerID : null;
    if (!providerID) return;
    const status = Number(record.status);
    if (!Number.isInteger(status) || status < 100 || status > 599) return;
    const modelID = typeof record.modelID === "string" ? record.modelID.slice(0, 200) : undefined;
    const headers: Record<string, string> = {};
    const rawHeaders = record.headers;
    if (rawHeaders && typeof rawHeaders === "object" && !Array.isArray(rawHeaders)) {
      for (const [key, value] of Object.entries(rawHeaders as Record<string, unknown>)) {
        const lower = key.toLowerCase();
        if (!/^(x-ratelimit-[a-z0-9-]+|retry-after)$/.test(lower)) continue;
        if (typeof value !== "string") continue;
        headers[lower] = value.replace(/[\r\n]/g, " ").slice(0, 300);
      }
    }
    const hasHeaders = Object.keys(headers).length > 0;
    if (!hasHeaders && status !== 429) return;
    const at = new Date().toISOString();
    this.deps.db.insertHeaderEvent({ at, providerID, modelID, status, headers, kind: status === 429 ? "rate_limited" : "rate_limits" });
    this.deps.db.setState(LAST_TELEMETRY_KEY, at);
    this.deps.db.setState(COUNT_KEY, String((Number(this.deps.db.getState(COUNT_KEY) ?? 0) || 0) + 1));
    this.deps.logger.info("Cabeçalhos de limite capturados", { providerID, status, headerCount: Object.keys(headers).length });
    this.deps.recordActivity?.({ providerID, at, status, retryAfter: headers["retry-after"] });
    this.deps.onChange("plugin-telemetry");
  }
}

function validToken(value: string | string[] | undefined, expected: string): boolean {
  if (typeof value !== "string" || value.length !== expected.length) return false;
  const a = Buffer.from(value);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const PLUGIN_SOURCE = `${MARKER}
// This file is managed by OpenCode Control Center. It only observes response
// status and rate-limit headers. It never reads prompts, bodies or credentials.
// Remove it from the app (Settings → Integração) to restore the configuration.

const TELEMETRY_URL = "http://127.0.0.1:41917/telemetry";
const TELEMETRY_TOKEN = "__OCC_TOKEN__";
const ALLOWED = /^(x-ratelimit-[a-z0-9-]+|retry-after)$/;

type HookEvent = {
  model?: { id?: string; providerID?: string };
  request?: { url?: string };
  response?: { status?: number; headers?: Headers | Record<string, string> };
};

function providerFor(event: HookEvent): "groq" | "google" | null {
  const modelProvider = event.model?.providerID;
  if (modelProvider === "groq" || modelProvider === "google") return modelProvider;
  const url = typeof event.request?.url === "string" ? event.request.url : "";
  if (url.includes("api.groq.com")) return "groq";
  if (url.includes("generativelanguage.googleapis.com")) return "google";
  return null;
}

function headerEntries(headers: unknown): Array<[string, string]> {
  if (!headers) return [];
  if (typeof (headers as Headers).entries === "function") {
    return [...(headers as Headers).entries()];
  }
  return Object.entries(headers as Record<string, string>);
}

export default {
  id: "opencode-control-center.telemetry",
  async setup(ctx: any) {
    await ctx.session.hook("http.response", (event: HookEvent) => {
      try {
        const providerID = providerFor(event);
        if (!providerID) return;
        const status = Number(event.response?.status ?? 0);
        if (!status) return;
        const headers: Record<string, string> = {};
        for (const [key, value] of headerEntries(event.response?.headers as unknown)) {
          const lower = String(key).toLowerCase();
          if (ALLOWED.test(lower)) headers[lower] = String(value).slice(0, 300);
        }
        if (Object.keys(headers).length === 0 && status !== 429) return;
        const payload = {
          v: 1,
          providerID,
          modelID: typeof event.model?.id === "string" ? event.model.id : undefined,
          status,
          headers,
        };
        void fetch(TELEMETRY_URL, {
          method: "POST",
          headers: { "content-type": "application/json", "x-occ-token": TELEMETRY_TOKEN },
          body: JSON.stringify(payload),
        }).catch(() => undefined);
      } catch {
        // Never interfere with provider requests.
      }
    });
  },
};
`;
