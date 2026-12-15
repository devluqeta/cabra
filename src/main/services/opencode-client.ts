import type { DiscoveredServer } from "./discovery";
import { fetchJson } from "../lib/http";
import { ProviderFetchError, safeErrorMessage } from "../lib/errors";
import type { Logger } from "../lib/logger";

export interface OpenCodeProviderInfo {
  id: string;
  integrationID?: string;
  name: string;
  activation: "auto" | "enabled" | "disabled";
  package?: string;
  settings?: { baseURL?: string; [key: string]: unknown };
  headers?: Record<string, string>;
}

export interface OpenCodeModelInfo {
  id: string;
  modelID: string;
  providerID: string;
  name: string;
  family?: string;
  type?: string;
  status?: "alpha" | "beta" | "deprecated" | "active";
  enabled?: boolean;
  cost?: Array<{ input?: number; output?: number; cache?: { read?: number; write?: number }; tier?: unknown }>;
  limit?: { context?: number; input?: number; output?: number };
  capabilities?: Record<string, unknown>;
  time?: { released?: number };
}

interface Wrapped<T> {
  location?: { directory?: string };
  data: T;
}

export interface OpenCodeCredentialRaw {
  id: string;
  integrationID?: string;
  label: string;
  active?: boolean;
  value?: {
    type?: string;
    key?: string;
    access?: string;
    refresh?: string;
    methodID?: string;
    [key: string]: unknown;
  };
}

export interface OpenCodeUsageLimits {
  workspace?: { id: string; name?: string; usageURL?: string };
  go?: {
    rolling?: { percent: number; limited: boolean; resetsAt: number };
    weekly?: { percent: number; limited: boolean; resetsAt: number };
    monthly?: { percent: number; limited: boolean; resetsAt: number };
  };
  budgets?: Array<{
    id: string;
    limit: number;
    spent: number;
    scope: "each" | "combined";
    per: "set" | "model";
    coverage: "all" | "models";
    models?: Array<{ providerID: string; modelID: string; name: string; spent?: number }>;
    vendors?: string[];
    picked?: boolean;
    shared?: boolean;
    resetsAt?: number;
  }>;
}

export interface ActiveSessions {
  [sessionID: string]: { type: "running" | "idle" | string; [key: string]: unknown };
}

export class OpenCodeClient {
  readonly url: string;
  private readonly password: string | null;

  constructor(server: DiscoveredServer) {
    this.url = server.url;
    this.password = server.password;
  }

  private headers(): Record<string, string> {
    return this.password ? { Authorization: `Basic ${Buffer.from(`opencode:${this.password}`, "utf8").toString("base64")}` } : {};
  }

  async request<T>(path: string, options?: { timeoutMs?: number; method?: "GET" | "POST"; body?: string }): Promise<T> {
    const response = await fetchJson<T>(`${this.url}${path}`, {
      headers: { ...this.headers(), ...(options?.body ? { "Content-Type": "application/json" } : {}) },
      timeoutMs: options?.timeoutMs ?? 10_000,
      method: options?.method,
      body: options?.body,
      providerID: "opencode-local",
      source: `${options?.method ?? "GET"} ${path}`,
    });
    return response.data;
  }

  async getInfo(): Promise<{ version: string; pid?: number; hostname?: string; urls?: string[] }> {
    return this.request("/api/info", { timeoutMs: 4_000 });
  }

  async listProviders(): Promise<OpenCodeProviderInfo[]> {
    const response = await this.request<Wrapped<OpenCodeProviderInfo[]>>("/api/provider");
    return Array.isArray(response.data) ? response.data : [];
  }

  async listModels(): Promise<OpenCodeModelInfo[]> {
    const response = await this.request<Wrapped<OpenCodeModelInfo[]>>("/api/model", { timeoutMs: 20_000 });
    return Array.isArray(response.data) ? response.data : [];
  }

  async listCredentials(): Promise<OpenCodeCredentialRaw[]> {
    const response = await this.request<{ data?: OpenCodeCredentialRaw[] }>("/api/credential", { timeoutMs: 10_000 });
    return Array.isArray(response.data) ? response.data : [];
  }

  async getActiveSessions(): Promise<ActiveSessions> {
    const response = await this.request<{ data?: ActiveSessions }>("/api/session/active", { timeoutMs: 6_000 });
    return response.data ?? {};
  }

  async getUsageLimits(): Promise<OpenCodeUsageLimits> {
    const response = await this.request<Wrapped<OpenCodeUsageLimits>>("/api/experimental/usage/limits", { timeoutMs: 8_000 });
    return response.data;
  }

  async listRecentSessions(limit = 20): Promise<Array<{ id: string; title?: string; time?: { created?: number; updated?: number } }>> {
    const response = await this.request<Wrapped<Array<{ id: string; title?: string; time?: { created?: number; updated?: number } }>>>(
      `/api/session?limit=${Math.max(1, Math.min(100, limit))}`,
      { timeoutMs: 8_000 },
    );
    return Array.isArray(response.data) ? response.data : [];
  }

  async verifyCredential(): Promise<{ ok: boolean; message: string }> {
    try {
      await this.getInfo();
      return { ok: true, message: "Conexão autenticada com a API local do OpenCode." };
    } catch (error) {
      return { ok: false, message: safeErrorMessage(error) };
    }
  }
}

export interface OpenCodeEventCallbacks {
  onConnected: () => void;
  onEvent: (type: string, data: Record<string, unknown>, created: number, id: string | null) => void;
  onDisconnected: (reason: string, willRetry: boolean) => void;
  onReconnect: () => void;
  onHeartbeat?: () => void;
}

const INTERESTING_TYPES = new Set([
  "server.connected",
  "session.usage.updated",
  "session.usage.recorded",
  "session.step.started",
  "session.step.first-token",
  "session.step.ended",
  "session.model.selected",
  "session.created",
  "session.deleted",
  "session.idle",
  "session.error",
  "session.execution.failed",
  "session.execution.succeeded",
  "session.compacted",
  "provider.updated",
]);

export class OpenCodeEventStream {
  private controller: AbortController | null = null;
  private stopped = true;
  private attempt = 0;
  private watchdog: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private connectedOnce = false;

  constructor(
    private readonly callbacks: OpenCodeEventCallbacks,
    private readonly logger: Logger,
  ) {}

  start(server: DiscoveredServer): void {
    this.stop();
    this.stopped = false;
    this.connectedOnce = false;
    this.attempt = 0;
    void this.loop(server);
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.watchdog) {
      clearTimeout(this.watchdog);
      this.watchdog = null;
    }
    this.controller?.abort();
    this.controller = null;
  }

  getAttempt(): number {
    return this.attempt;
  }

  private async loop(server: DiscoveredServer): Promise<void> {
    while (!this.stopped) {
      const controller = new AbortController();
      this.controller = controller;
      let endedReason = "Conexão encerrada.";
      try {
        const headers: Record<string, string> = {
          Accept: "text/event-stream",
          "Cache-Control": "no-cache",
        };
        if (server.password) {
          headers.Authorization = `Basic ${Buffer.from(`opencode:${server.password}`, "utf8").toString("base64")}`;
        }
        const response = await fetch(`${server.url}/api/event`, { headers, signal: controller.signal });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} ao abrir o stream de eventos.`);
        }
        if (!response.body) throw new Error("Stream de eventos sem corpo.");
        this.attempt = 0;
        this.connectedOnce = true;
        this.callbacks.onConnected();
        this.resetWatchdog(controller);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (!this.stopped) {
          const { value, done } = await reader.read();
          if (done) break;
          this.resetWatchdog(controller);
          buffer += decoder.decode(value, { stream: true });
          let boundary: number;
          while ((boundary = buffer.indexOf("\n\n")) >= 0) {
            const frame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            this.handleFrame(frame);
          }
          if (buffer.length > 4_000_000) buffer = "";
        }
        endedReason = "O servidor encerrou o stream de eventos.";
      } catch (error) {
        if (this.stopped) return;
        endedReason = safeErrorMessage(error);
      } finally {
        if (this.watchdog) {
          clearTimeout(this.watchdog);
          this.watchdog = null;
        }
        if (this.controller === controller) this.controller = null;
      }
      if (this.stopped) return;
      this.attempt += 1;
      this.callbacks.onDisconnected(endedReason, true);
      const delay = Math.min(30_000, 1_000 * 2 ** Math.min(this.attempt - 1, 5)) + Math.floor(Math.random() * 500);
      this.logger.debug("Reconectando stream do OpenCode", { attempt: this.attempt, delayMs: delay });
      await new Promise<void>((resolve) => {
        this.reconnectTimer = setTimeout(resolve, delay);
      });
      this.reconnectTimer = null;
      if (this.stopped) return;
      if (this.connectedOnce) this.callbacks.onReconnect();
    }
  }

  private resetWatchdog(controller: AbortController): void {
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = setTimeout(() => {
      controller.abort(new Error("heartbeat ausente"));
    }, 45_000);
  }

  private handleFrame(frame: string): void {
    if (!frame || frame.startsWith(":")) {
      this.callbacks.onHeartbeat?.();
      return;
    }
    const data = frame
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) return;
    const typeMatch = /"type"\s*:\s*"([^"]+)"/.exec(data);
    const type = typeMatch?.[1] ?? "unknown";
    if (!INTERESTING_TYPES.has(type)) return;
    try {
      const parsed = JSON.parse(data) as { type?: string; created?: number; id?: string; data?: Record<string, unknown> };
      if (!parsed.type || !INTERESTING_TYPES.has(parsed.type)) return;
      this.callbacks.onEvent(parsed.type, parsed.data ?? {}, typeof parsed.created === "number" ? parsed.created : Date.now(), parsed.id ?? null);
    } catch {
      // Ignore malformed frames. Never log event content.
    }
  }
}

export function isAuthError(error: unknown): boolean {
  return error instanceof ProviderFetchError && (error.status === 401 || error.status === 403);
}
