import { execFile } from "node:child_process";
import fs from "node:fs";
import { promisify } from "node:util";
import type { ConnectionStatus, DiagnosticStep, AppSettings } from "../../shared/types";
import { fetchJson } from "../lib/http";
import { safeErrorMessage } from "../lib/errors";
import type { Logger } from "../lib/logger";
import { getOpenCodePaths, type OpenCodePaths } from "../lib/paths";
import type { AppDatabase } from "../lib/database";
import type { CredentialVault } from "../services/vault";

const execFileAsync = promisify(execFile);
const LAST_URL_KEY = "opencode.last-url";

export interface DiscoveredServer {
  url: string;
  password: string | null;
  authSource: ConnectionStatus["authSource"];
  version: string;
  pid: number | null;
  hostname: string | null;
  urls: string[];
  paths: OpenCodePaths;
  info: {
    version: string;
    pid?: number;
    hostname?: string;
    urls?: string[];
    paths?: Record<string, string>;
    capabilities?: Record<string, unknown>;
  };
}

export class OpenCodeDiscovery {
  private server: DiscoveredServer | null = null;
  private status: ConnectionStatus;
  private discovering: Promise<DiscoveredServer | null> | null = null;
  private readonly paths: OpenCodePaths;

  constructor(
    private readonly db: AppDatabase,
    private readonly vault: CredentialVault,
    private readonly logger: Logger,
  ) {
    this.paths = getOpenCodePaths();
    this.status = this.baseStatus();
  }

  getPaths(): OpenCodePaths {
    return this.paths;
  }

  getServer(): DiscoveredServer | null {
    return this.server;
  }

  getStatus(): ConnectionStatus {
    return structuredClone(this.status);
  }

  setEventStream(state: ConnectionStatus["eventStream"], detail?: { attempt?: number; error?: string }): void {
    this.status.eventStream = state;
    if (detail?.attempt !== undefined) this.status.reconnectAttempts = detail.attempt;
    if (detail?.error) this.status.lastError = detail.error;
    if (state === "connected") this.status.reconnectAttempts = 0;
  }

  markEventAt(): void {
    this.status.lastEventAt = new Date().toISOString();
    if (this.status.state === "connected") this.status.eventStream = "connected";
  }

  markDisconnected(message: string): void {
    this.status.state = "disconnected";
    this.status.eventStream = "disconnected";
    this.status.lastError = message;
    this.status.lastCheckedAt = new Date().toISOString();
    this.server = null;
  }

  markConnecting(): void {
    if (this.status.state === "connected") return;
    this.status.state = "connecting";
    this.status.lastCheckedAt = new Date().toISOString();
  }

  markError(message: string): void {
    this.status.state = "error";
    this.status.lastError = message;
    this.status.lastCheckedAt = new Date().toISOString();
  }

  async discover(settings: AppSettings, force = false): Promise<DiscoveredServer | null> {
    if (this.discovering) return this.discovering;
    this.discovering = this.runDiscovery(settings, force).finally(() => {
      this.discovering = null;
    });
    return this.discovering;
  }

  private async runDiscovery(settings: AppSettings, force: boolean): Promise<DiscoveredServer | null> {
    this.markConnecting();
    const steps: DiagnosticStep[] = [];
    const manual = settings.opencode.mode === "manual";
    const service = this.readServiceFile(steps);
    const manualPassword = this.vault.get("opencode-service");
    const password = service.password ?? manualPassword ?? null;
    this.status.authSource = service.password ? "service-file" : manualPassword ? "manual" : "none";
    this.status.lastCheckedAt = new Date().toISOString();

    if (!password) {
      steps.push({ id: "auth", label: "Autenticação local", state: "error", detail: "Senha do serviço OpenCode não encontrada. Informe a senha em Configurações." });
    } else {
      steps.push({ id: "auth", label: "Autenticação local", state: "ok", detail: service.password ? "Senha obtida de service.json (mantida apenas em memória)." : "Senha manual armazenada no cofre protegido." });
    }

    const candidates: string[] = [];
    if (manual) {
      const normalized = normalizeBaseUrl(settings.opencode.manualURL);
      if (normalized) candidates.push(normalized);
      else steps.push({ id: "manual", label: "Endpoint manual", state: "error", detail: "Modo manual ativo, mas nenhuma URL válida foi informada." });
    } else {
      const lastUrl = this.db.getState(LAST_URL_KEY);
      if (lastUrl) candidates.push(lastUrl);
      const ports = await this.findOpenCodePorts(steps);
      for (const port of ports) candidates.push(`http://127.0.0.1:${port}`);
      if (settings.opencode.autoDiscover && !ports.length) {
        for (const port of [28894, 4096, 3000]) candidates.push(`http://127.0.0.1:${port}`);
      }
    }
    const unique = [...new Set(candidates.map(normalizeBaseUrl).filter((value): value is string => Boolean(value)))];

    if (!unique.length) {
      steps.push({ id: "endpoint", label: "Servidor OpenCode", state: "error", detail: "Nenhum endpoint candidato encontrado. Abra o OpenCode Desktop ou configure a URL manualmente." });
      this.finishFailure(steps, "Servidor local do OpenCode não encontrado.");
      return null;
    }

    let lastError: string | null = null;
    for (const baseUrl of unique) {
      try {
        const info = await probeInfo(baseUrl, password);
        const server: DiscoveredServer = {
          url: baseUrl,
          password,
          authSource: this.status.authSource,
          version: info.version,
          pid: typeof info.pid === "number" ? info.pid : null,
          hostname: typeof info.hostname === "string" ? info.hostname : null,
          urls: Array.isArray(info.urls) ? info.urls.filter((url): url is string => typeof url === "string") : [],
          paths: this.paths,
          info,
        };
        this.server = server;
        this.db.setState(LAST_URL_KEY, baseUrl);
        this.status = {
          ...this.baseStatus(),
          state: "connected",
          url: baseUrl,
          version: info.version,
          pid: server.pid,
          hostname: server.hostname,
          authSource: server.authSource,
          lastCheckedAt: new Date().toISOString(),
          lastConnectedAt: new Date().toISOString(),
          lastError: null,
          eventStream: this.status.eventStream === "disabled" ? "disabled" : "reconnecting",
          lastEventAt: this.status.lastEventAt,
          diagnostics: [
            ...steps,
            { id: "endpoint", label: "Servidor OpenCode", state: "ok", detail: `API v${info.version} encontrada em ${baseUrl}.` },
            { id: "auth-check", label: "Verificação de autenticação", state: "ok", detail: "Autenticação Basic aceita pela API local." },
          ],
        };
        this.logger.info("OpenCode local descoberto", { version: info.version, url: baseUrl, pid: server.pid });
        return server;
      } catch (error) {
        lastError = safeErrorMessage(error);
        this.logger.debug("Endpoint OpenCode rejeitado", { url: baseUrl, error: lastError });
      }
    }

    steps.push({
      id: "endpoint",
      label: "Servidor OpenCode",
      state: "error",
      detail: lastError ?? "Nenhum endpoint respondeu com autenticação válida.",
    });
    this.finishFailure(steps, lastError ?? "Não foi possível conectar ao servidor local do OpenCode.");
    return null;
  }

  private finishFailure(steps: DiagnosticStep[], message: string): void {
    this.server = null;
    this.status = {
      ...this.status,
      state: "error",
      url: null,
      lastCheckedAt: new Date().toISOString(),
      lastError: message,
      eventStream: "disconnected",
      diagnostics: steps,
    };
    this.logger.warn("Falha na descoberta do OpenCode", { message });
  }

  private baseStatus(): ConnectionStatus {
    const cliFound = Boolean(this.paths.cliPath);
    const desktopFound = fs.existsSync(this.paths.desktopConfigDir) || Boolean(this.paths.desktopPath);
    return {
      state: "disconnected",
      url: null,
      version: null,
      pid: null,
      hostname: null,
      authSource: "none",
      desktopDetected: desktopFound,
      desktopPath: this.paths.desktopPath,
      cliPath: this.paths.cliPath,
      configPath: this.paths.configDir,
      databasePath: this.paths.databasePath,
      lastCheckedAt: null,
      lastConnectedAt: null,
      lastError: null,
      eventStream: "disabled",
      lastEventAt: null,
      reconnectAttempts: 0,
      diagnostics: [
        {
          id: "desktop",
          label: "OpenCode Desktop",
          state: desktopFound ? "ok" : "warning",
          detail: desktopFound ? "Instalação do OpenCode Desktop detectada." : "OpenCode Desktop não detectado nos caminhos conhecidos.",
        },
        {
          id: "cli",
          label: "CLI do OpenCode",
          state: cliFound ? "ok" : "warning",
          detail: this.paths.cliPath ?? "CLI não encontrada no diretório do aplicativo.",
        },
      ],
    };
  }

  private readServiceFile(steps: DiagnosticStep[]): { password: string | null } {
    try {
      const raw = fs.readFileSync(this.paths.serviceFile, "utf8");
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const password = typeof parsed.password === "string" && parsed.password.length > 0 ? parsed.password : null;
      steps.push({
        id: "service-file",
        label: "Arquivo de serviço",
        state: password ? "ok" : "warning",
        detail: password ? "service.json lido; segredo mantido somente em memória." : "service.json encontrado, mas sem senha utilizável.",
      });
      return { password };
    } catch {
      steps.push({
        id: "service-file",
        label: "Arquivo de serviço",
        state: "warning",
        detail: "service.json não encontrado. O OpenCode Desktop pode não estar iniciado.",
      });
      return { password: null };
    }
  }

  private async findOpenCodePorts(steps: DiagnosticStep[]): Promise<number[]> {
    try {
      const { stdout } = await execFileAsync("tasklist", ["/FO", "CSV", "/NH"], { timeout: 8_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
      const pids = new Set<number>();
      for (const line of stdout.split(/\r?\n/)) {
        const columns = parseCsvLine(line);
        if (columns.length < 2) continue;
        const image = (columns[0] ?? "").toLowerCase();
        if (image === "opencode-cli.exe" || image === "opencode.exe" || image === "opencode-desktop.exe") {
          const pid = Number(columns[1]);
          if (Number.isFinite(pid) && pid > 0) pids.add(pid);
        }
      }
      if (pids.size === 0) {
        steps.push({ id: "process", label: "Processo do OpenCode", state: "warning", detail: "Nenhum processo opencode-cli.exe em execução." });
        return [];
      }
      const netstat = await execFileAsync("netstat", ["-ano", "-p", "tcp"], { timeout: 10_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
      const ports = new Set<number>();
      for (const line of netstat.stdout.split(/\r?\n/)) {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 5 || parts[0].toUpperCase() !== "TCP") continue;
        if (parts[3].toUpperCase() !== "LISTENING") continue;
        const pid = Number(parts[4]);
        if (!pids.has(pid)) continue;
        const port = parsePort(parts[1]);
        if (port) ports.add(port);
      }
      steps.push({
        id: "process",
        label: "Processo do OpenCode",
        state: ports.size ? "ok" : "warning",
        detail: ports.size
          ? `${pids.size} processo(s) OpenCode; porta(s) local(is) detectada(s): ${[...ports].join(", ")}.`
          : "Processo(s) OpenCode encontrados, mas sem porta TCP local identificada.",
      });
      return [...ports];
    } catch (error) {
      steps.push({
        id: "process",
        label: "Processo do OpenCode",
        state: "warning",
        detail: `Não foi possível enumerar processos/portas: ${safeErrorMessage(error)}`,
      });
      return [];
    }
  }
}

async function probeInfo(baseUrl: string, password: string | null): Promise<DiscoveredServer["info"]> {
  const headers: Record<string, string> = password
    ? { Authorization: `Basic ${Buffer.from(`opencode:${password}`, "utf8").toString("base64")}` }
    : {};
  const response = await fetchJson<DiscoveredServer["info"]>(`${baseUrl}/api/info`, {
    headers,
    timeoutMs: 3_500,
    providerID: "opencode-local",
    source: "GET /api/info",
  });
  const data = response.data;
  if (!data || typeof data !== "object" || typeof data.version !== "string") {
    throw new Error("Resposta de /api/info não contém uma versão válida do OpenCode.");
  }
  return data;
}

function normalizeBaseUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.pathname = url.pathname.replace(/\/+$/, "");
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

function parsePort(address: string): number | null {
  const match = /:(\d+)$/.exec(address);
  if (!match) return null;
  const port = Number(match[1]);
  return Number.isFinite(port) && port > 0 && port <= 65535 ? port : null;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      out.push(value);
      value = "";
    } else {
      value += char;
    }
  }
  if (value || line.endsWith(",")) out.push(value);
  return out;
}
