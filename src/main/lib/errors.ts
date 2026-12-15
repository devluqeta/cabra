import { redactString } from "./logger";

export class ProviderFetchError extends Error {
  readonly status?: number;
  readonly retryAfterMs?: number;
  readonly providerID: string;
  readonly source: string;

  constructor(providerID: string, source: string, message: string, options?: { status?: number; retryAfterMs?: number; cause?: unknown }) {
    super(redactString(message), { cause: options?.cause });
    this.name = "ProviderFetchError";
    this.providerID = providerID;
    this.source = source;
    this.status = options?.status;
    this.retryAfterMs = options?.retryAfterMs;
  }
}

export function safeErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message || error.name;
    if (/abort/i.test(message)) return "Tempo limite excedido na consulta.";
    return redactString(message).slice(0, 400);
  }
  return redactString(String(error)).slice(0, 400);
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || /aborted/i.test(error.message));
}
