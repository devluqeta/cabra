import { ProviderFetchError } from "./errors";

export interface HttpJsonOptions {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  providerID?: string;
  source?: string;
  allowAnyHttp?: boolean;
}

export interface HttpJsonResponse<T> {
  status: number;
  headers: Record<string, string>;
  data: T;
  text: string;
  cacheMaxAgeMs: number | undefined;
  durationMs: number;
}

export function assertSafeUrl(raw: string, allowAnyHttp = false): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("URL inválida.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Apenas URLs HTTP(S) são permitidas.");
  }
  if (!allowAnyHttp && url.protocol === "http:" && !isLoopback(url.hostname)) {
    throw new Error("Conexões HTTP sem TLS são permitidas apenas para serviços locais.");
  }
  if (url.username || url.password) throw new Error("A URL não pode conter credenciais.");
  return url;
}

export function isLoopback(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

export async function fetchJson<T>(rawUrl: string, options: HttpJsonOptions = {}): Promise<HttpJsonResponse<T>> {
  const url = assertSafeUrl(rawUrl, options.allowAnyHttp);
  const timeoutMs = options.timeoutMs ?? 12_000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);
  const onAbort = () => controller.abort(options.signal?.reason);
  options.signal?.addEventListener("abort", onAbort, { once: true });
  const startedAt = Date.now();
  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": "OpenCodeControlCenter/1.0 (+local)",
      ...options.headers,
    };
    if (options.body !== undefined && !headers["Content-Type"] && !headers["content-type"]) {
      headers["Content-Type"] = "application/json";
    }
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body,
      signal: controller.signal,
      redirect: "follow",
    });
    const text = await response.text();
    const headerRecord: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headerRecord[key.toLowerCase()] = value;
    });
    if (!response.ok) {
      let message = `HTTP ${response.status}`;
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        const errorObject = parsed.error as Record<string, unknown> | string | undefined;
        const candidate =
          (typeof errorObject === "object" && errorObject && typeof errorObject.message === "string" && errorObject.message) ||
          (typeof parsed.message === "string" && parsed.message) ||
          (typeof parsed.error === "string" && parsed.error) ||
          (typeof parsed.detail === "string" && parsed.detail);
        if (candidate) message = `${message}: ${candidate}`;
      } catch {
        if (text && text.length < 300 && !text.trim().startsWith("<")) message = `${message}: ${text.trim()}`;
      }
      throw new ProviderFetchError(options.providerID ?? "unknown", options.source ?? url.pathname, message, {
        status: response.status,
        retryAfterMs: parseRetryAfterHeader(headerRecord["retry-after"]),
      });
    }
    let data: T;
    try {
      data = JSON.parse(text) as T;
    } catch {
      throw new ProviderFetchError(options.providerID ?? "unknown", options.source ?? url.pathname, "Resposta não é JSON válido.", {
        status: response.status,
      });
    }
    return {
      status: response.status,
      headers: headerRecord,
      data,
      text,
      cacheMaxAgeMs: parseCacheMaxAge(headerRecord["cache-control"]),
      durationMs: Date.now() - startedAt,
    };
  } catch (error) {
    if (error instanceof ProviderFetchError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new ProviderFetchError(options.providerID ?? "unknown", options.source ?? url.pathname, "Tempo limite excedido na consulta ao provedor.", {
        cause: error,
      });
    }
    throw new ProviderFetchError(
      options.providerID ?? "unknown",
      options.source ?? url.pathname,
      error instanceof Error ? error.message : "Falha de rede ao consultar o provedor.",
      { cause: error },
    );
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", onAbort);
  }
}

export function parseRetryAfterHeader(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.max(0, Number(trimmed) * 1000);
  const ts = Date.parse(trimmed);
  if (Number.isFinite(ts)) return Math.max(0, ts - Date.now());
  return undefined;
}

export function parseCacheMaxAge(cacheControl: string | undefined): number | undefined {
  if (!cacheControl) return undefined;
  const match = /(?:^|,)\s*max-age\s*=\s*(\d+)/i.exec(cacheControl);
  if (!match) return undefined;
  return Math.max(0, Number(match[1]) * 1000);
}

export function getHeader(headers: Record<string, string>, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = headers[name.toLowerCase()];
    if (value !== undefined) return value;
  }
  return undefined;
}
