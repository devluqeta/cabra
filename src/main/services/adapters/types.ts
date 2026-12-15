import type { AccountFact, AppSettings, CredentialTestResult, ProviderError, QuotaLimit, Reliability } from "../../../shared/types";
import type { AppDatabase } from "../../lib/database";
import type { Logger } from "../../lib/logger";
import type { OpenCodeClient } from "../opencode-client";

export interface AdapterOutcome {
  limits: QuotaLimit[];
  accountFacts: AccountFact[];
  freeModelIDs: string[];
  reliability: Reliability;
  notes: string[];
  cacheMs?: number;
  accountLabel?: string;
  isFreeTier?: boolean;
  credentialValid?: boolean | null;
}

export interface AdapterContext {
  providerID: string;
  providerName: string;
  credential: string | null;
  now: Date;
  settings: AppSettings;
  db: AppDatabase;
  logger: Logger;
  opencodeClient: OpenCodeClient | null;
  signal?: AbortSignal;
  getCredential(providerID: string): string | null;
}

export interface ProviderAdapter {
  id: "openrouter" | "tokenharbor" | "groq" | "google" | "opencode" | "generic" | "unsupported";
  name: string;
  requiresCredential: boolean;
  officialPanelURL?: string;
  defaultRefreshMs: number;
  supports(providerID: string, settings: AppSettings): boolean;
  fetch(context: AdapterContext): Promise<AdapterOutcome>;
  testCredential(context: AdapterContext): Promise<CredentialTestResult>;
  credentialPrefixes?: string[];
}

export class MissingCredentialError extends Error {
  constructor(public readonly providerID: string) {
    super("Credencial não vinculada.");
    this.name = "MissingCredentialError";
  }
}

export function adapterError(providerID: string, source: string, message: string, status?: number, retryAfterMs?: number): ProviderError {
  return {
    id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    status,
    message,
    source,
    retryAfter: retryAfterMs ? new Date(Date.now() + retryAfterMs).toISOString() : undefined,
  };
}
