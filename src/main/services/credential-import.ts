import crypto from "node:crypto";
import fs from "node:fs";
import type {
  CredentialOrigin,
  CredentialScan,
  CredentialSourceReport,
  DetectedCredential,
  ImportOutcome,
  ImportedCredentialSummary,
  NewCredentialNotice,
  SyncSummary,
} from "../../shared/types";
import type { AppDatabase } from "../lib/database";
import type { Logger } from "../lib/logger";
import { safeErrorMessage } from "../lib/errors";
import { getOpenCodePaths, type OpenCodePaths } from "../lib/paths";
import type { SettingsService } from "./settings";
import type { CredentialVault } from "./vault";
import type { AdapterRegistry } from "./adapters/registry";
import type { OpenCodeClient } from "./opencode-client";

export interface CredentialImportDeps {
  db: AppDatabase;
  vault: CredentialVault;
  settings: SettingsService;
  logger: Logger;
  registry: AdapterRegistry;
  getClient: () => OpenCodeClient | null;
  paths?: OpenCodePaths;
  catalogCounts: () => { providers: number; models: number };
  recordActivity: (input: {
    title: string;
    detail: string;
    severity: "info" | "success" | "warning" | "error";
    providerID?: string;
  }) => void;
}

/** Internal record. Secret is held only for the duration of an import call. */
interface CollectedCredential {
  ref: string;
  providerID: string;
  integrationID: string;
  label: string;
  masked: string;
  secret: string;
  origin: CredentialOrigin;
  active: boolean;
  keyFormat: "key" | "oauth" | "external";
}

interface ImportRecord {
  providerID: string;
  fingerprint: string;
  label: string;
  masked: string;
  importedAt: string;
}

const IMPORTS_KEY = "credential.imports";
const MAX_AUTH_FILE_BYTES = 4 * 1024 * 1024;

/**
 * Discovers credentials used by the local OpenCode installation, imports them
 * into the DPAPI vault after explicit authorization, and detects new/updated
 * credentials. The full secret never leaves this module except into the vault.
 */
export class CredentialImportService {
  private readonly paths: OpenCodePaths;

  constructor(private readonly deps: CredentialImportDeps) {
    this.paths = deps.paths ?? getOpenCodePaths();
  }

  async scan(): Promise<CredentialScan> {
    const collected = await this.collect();
    return this.toScan(collected.credentials, collected.sources, collected.apiAvailable);
  }

  async checkForNew(): Promise<NewCredentialNotice> {
    const scan = await this.scan();
    const relevant = scan.credentials.filter((credential) => credential.importable && (credential.changed || this.isNew(credential)));
    return {
      detectedAt: scan.scannedAt,
      newCount: scan.counts.new,
      changedCount: scan.counts.changed,
      credentials: relevant,
    };
  }

  listImported(): ImportedCredentialSummary[] {
    const records = this.readImportRecords();
    return records.map((record) => {
      return {
        providerID: record.providerID,
        providerName: providerLabel(record.providerID),
        label: record.label,
        masked: record.masked,
        importedAt: record.importedAt,
        changed: false,
      };
    });
  }

  /**
   * Imports the selected credentials (or every importable one when `refs` is
   * omitted). Returns a per-provider outcome list. Never deletes vault entries
   * because a source became temporarily unreadable.
   */
  async importCredentials(refs?: string[]): Promise<SyncSummary> {
    const collected = await this.collect();
    const wanted = refs && refs.length ? new Set(refs) : null;
    const outcomes: ImportOutcome[] = [];
    const records = this.readImportRecords();
    const byProvider = new Map(records.map((record) => [record.providerID, record]));

    if (!this.deps.vault.isAvailable()) {
      return {
        ok: false,
        message: "A proteção de credenciais do Windows não está disponível; nada foi importado.",
        at: new Date().toISOString(),
        providers: this.deps.catalogCounts().providers,
        models: this.deps.catalogCounts().models,
        imported: 0,
        updated: 0,
        unchanged: 0,
        removed: 0,
        failed: 0,
        outcomes: [],
      };
    }

    for (const credential of collected.credentials) {
      if (wanted && !wanted.has(credential.ref)) continue;
      const importable = this.resolveAdapterID(credential.providerID) !== "unsupported";
      if (!importable) {
        outcomes.push({
          providerID: credential.providerID,
          providerName: providerLabel(credential.providerID),
          status: "skipped",
          message: "Nenhum adaptador de cota consome esta credencial; ela permanece intacta no OpenCode.",
        });
        continue;
      }
      const fingerprint = fingerprintOf(credential.providerID, credential.secret);
      const vaultFingerprint = this.vaultFingerprint(credential.providerID);
      if (vaultFingerprint === fingerprint) {
        outcomes.push({
          providerID: credential.providerID,
          providerName: providerLabel(credential.providerID),
          status: "unchanged",
          message: "Credencial já importada e idêntica — nenhuma cópia nova foi criada.",
        });
        if (!byProvider.has(credential.providerID)) {
          const record: ImportRecord = {
            providerID: credential.providerID,
            fingerprint,
            label: credential.label,
            masked: credential.masked,
            importedAt: new Date().toISOString(),
          };
          records.push(record);
          byProvider.set(credential.providerID, record);
        }
        continue;
      }
      const isUpdate = Boolean(vaultFingerprint);
      try {
        this.deps.vault.set(
          credential.providerID,
          credential.secret,
          `${credential.label} (OpenCode)`,
          "opencode",
        );
        const record: ImportRecord = {
          providerID: credential.providerID,
          fingerprint,
          label: credential.label,
          masked: credential.masked,
          importedAt: new Date().toISOString(),
        };
        const existing = byProvider.get(credential.providerID);
        if (existing) Object.assign(existing, record);
        else {
          records.push(record);
          byProvider.set(credential.providerID, record);
        }
        outcomes.push({
          providerID: credential.providerID,
          providerName: providerLabel(credential.providerID),
          status: isUpdate ? "updated" : "imported",
          message: isUpdate
            ? "Credencial atualizada no cofre DPAPI (a anterior foi substituída com segurança)."
            : "Importado com sucesso para o cofre DPAPI.",
        });
        this.deps.recordActivity({
          title: isUpdate ? "Credencial atualizada do OpenCode" : "Credencial importada do OpenCode",
          detail: `${providerLabel(credential.providerID)} · ${credential.masked}. O valor nunca é exibido nem registrado.`,
          severity: "success",
          providerID: credential.providerID,
        });
      } catch (error) {
        outcomes.push({
          providerID: credential.providerID,
          providerName: providerLabel(credential.providerID),
          status: "failed",
          message: safeErrorMessage(error),
        });
      }
    }

    this.writeImportRecords(records);
    const imported = outcomes.filter((item) => item.status === "imported").length;
    const updated = outcomes.filter((item) => item.status === "updated").length;
    const unchanged = outcomes.filter((item) => item.status === "unchanged").length;
    const failed = outcomes.filter((item) => item.status === "failed").length;
    const removed = collected.anySourceAvailable
      ? this.countRemoved(records, collected.credentials)
      : 0;
    const counts = this.deps.catalogCounts();
    return {
      ok: failed === 0,
      message: buildImportMessage(imported, updated, unchanged, failed, removed),
      at: new Date().toISOString(),
      providers: counts.providers,
      models: counts.models,
      imported,
      updated,
      unchanged,
      removed,
      failed,
      outcomes,
    };
  }

  private async toScan(
    credentials: CollectedCredential[],
    sources: CredentialSourceReport[],
    apiAvailable: boolean,
  ): Promise<CredentialScan> {
    const records = this.readImportRecords();
    const importedProviders = new Set(records.map((record) => record.providerID));
    const detected: DetectedCredential[] = [];
    const seen = new Set<string>();
    let newCount = 0;
    let changedCount = 0;
    let importedCount = 0;
    let notImportable = 0;

    for (const credential of credentials) {
      // De-duplicate identical provider+secret pairs coming from both sources.
      const dedupeKey = `${credential.providerID}:${fingerprintOf(credential.providerID, credential.secret)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const adapterID = this.resolveAdapterID(credential.providerID);
      const importable = adapterID !== "unsupported";
      const vaultFingerprint = this.vaultFingerprint(credential.providerID);
      const sourceFingerprint = fingerprintOf(credential.providerID, credential.secret);
      const alreadyImported = Boolean(vaultFingerprint) || importedProviders.has(credential.providerID);
      const changed = Boolean(vaultFingerprint) && vaultFingerprint !== sourceFingerprint;
      const isNew = !vaultFingerprint && !importedProviders.has(credential.providerID);
      if (importable) {
        if (isNew) newCount += 1;
        if (changed) changedCount += 1;
        if (alreadyImported) importedCount += 1;
      } else {
        notImportable += 1;
      }
      detected.push({
        id: credential.ref,
        providerID: credential.providerID,
        providerName: providerLabel(credential.providerID),
        integrationID: credential.integrationID,
        label: credential.label,
        masked: credential.masked,
        origin: credential.origin,
        active: credential.active,
        alreadyImported,
        changed,
        importable,
        reason: importable
          ? changed
            ? "A credencial no OpenCode difere da cópia importada."
            : undefined
          : "Nenhum adaptador de cota para este provedor — visível apenas como informação.",
        keyFormat: credential.keyFormat,
      });
    }

    const removed = sources.some((source) => source.available)
      ? this.countRemoved(records, credentials)
      : 0;
    const connection = this.deps.getClient() !== null;
    const counts = this.deps.catalogCounts();
    const installed = safeExists(this.paths.desktopConfigDir) || safeExists(this.paths.databasePath);

    return {
      scannedAt: new Date().toISOString(),
      sources,
      credentials: detected,
      counts: {
        detected: detected.length,
        new: newCount,
        changed: changedCount,
        imported: importedCount,
        removed,
        notImportable,
      },
      openCode: {
        installed,
        apiAvailable: connection || apiAvailable,
        version: null,
        providers: counts.providers,
        models: counts.models,
      },
    };
  }

  private async collect(): Promise<{
    credentials: CollectedCredential[];
    sources: CredentialSourceReport[];
    apiAvailable: boolean;
    anySourceAvailable: boolean;
  }> {
    const credentials: CollectedCredential[] = [];
    const sources: CredentialSourceReport[] = [];
    let apiAvailable = false;

    // Source 1 — official local API (preferred: reflects live configuration).
    const client = this.deps.getClient();
    if (client) {
      apiAvailable = true;
      try {
        const raw = await client.listCredentials();
        let count = 0;
        for (const item of raw) {
          const secret = item.value?.key ?? item.value?.access ?? item.value?.refresh ?? null;
          if (!secret || typeof secret !== "string" || secret.length < 8) continue;
          const integrationID = item.integrationID ?? item.id;
          const providerID = this.mapProvider(integrationID, secret);
          credentials.push({
            ref: `api|${providerID}|${count}`,
            providerID,
            integrationID,
            label: item.label || integrationID,
            masked: maskPreview(secret),
            secret,
            origin: "opencode-api",
            active: item.active !== false,
            keyFormat: item.value?.key ? "key" : "oauth",
          });
          count += 1;
        }
        sources.push({
          id: "opencode-api",
          label: "API local do OpenCode",
          available: true,
          detail: `${count} credencial(is) legível(is) via /api/credential.`,
        });
      } catch (error) {
        sources.push({
          id: "opencode-api",
          label: "API local do OpenCode",
          available: false,
          detail: `A API respondeu com erro: ${safeErrorMessage(error)}`,
        });
      }
    } else {
      sources.push({
        id: "opencode-api",
        label: "API local do OpenCode",
        available: false,
        detail: "OpenCode Desktop não está conectado; a API de credenciais não está disponível agora.",
      });
    }

    // Source 2 — CLI auth file. Read-only, never modified.
    const auth = this.readAuthFile();
    if (auth.state === "ok") {
      let count = 0;
      for (const entry of auth.entries) {
        const providerID = this.mapProvider(entry.integrationID, entry.secret);
        credentials.push({
          ref: `file|${providerID}|${count}`,
          providerID,
          integrationID: entry.integrationID,
          label: `${entry.integrationID} (auth.json)`,
          masked: maskPreview(entry.secret),
          secret: entry.secret,
          origin: "opencode-auth-file",
          active: true,
          keyFormat: entry.keyFormat,
        });
        count += 1;
      }
      sources.push({
        id: "opencode-auth-file",
        label: "auth.json do OpenCode CLI",
        available: true,
        detail: `${count} credencial(is) lida(s) em ${this.paths.authFile}. Arquivo aberto somente para leitura.`,
      });
    } else {
      sources.push({
        id: "opencode-auth-file",
        label: "auth.json do OpenCode CLI",
        available: false,
        detail: auth.detail,
      });
    }

    const anySourceAvailable = sources.some((source) => source.available);
    return { credentials, sources, apiAvailable, anySourceAvailable };
  }

  private readAuthFile():
    | { state: "ok"; entries: Array<{ integrationID: string; secret: string; keyFormat: "key" | "oauth" | "external" }> }
    | { state: "unavailable"; detail: string } {
    try {
      const stat = fs.statSync(this.paths.authFile);
      if (stat.size > MAX_AUTH_FILE_BYTES) {
        return { state: "unavailable", detail: "auth.json excede o tamanho esperado e foi ignorado por segurança." };
      }
      const raw = fs.readFileSync(this.paths.authFile, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { state: "unavailable", detail: "auth.json não contém um objeto de credenciais válido." };
      }
      const entries: Array<{ integrationID: string; secret: string; keyFormat: "key" | "oauth" | "external" }> = [];
      for (const [integrationID, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (!/^[a-zA-Z0-9._-]{1,80}$/.test(integrationID)) continue;
        if (!value || typeof value !== "object") continue;
        const record = value as Record<string, unknown>;
        const secret =
          typeof record.key === "string"
            ? record.key
            : typeof record.access === "string"
              ? record.access
              : typeof record.refresh === "string"
                ? record.refresh
                : null;
        if (!secret || secret.length < 8) continue;
        entries.push({
          integrationID,
          secret,
          keyFormat: typeof record.key === "string" ? "key" : typeof record.access === "string" ? "oauth" : "external",
        });
      }
      return { state: "ok", entries };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") {
        return { state: "unavailable", detail: "auth.json do OpenCode CLI não foi encontrado nesta instalação." };
      }
      return { state: "unavailable", detail: `Não foi possível ler auth.json: ${safeErrorMessage(error)}` };
    }
  }

  private mapProvider(integrationID: string, secret: string): string {
    const compatible = this.deps.registry.compatibleProviders(integrationID, secret);
    if (compatible.length) return compatible[0];
    // Fall back to the integration id so it can still be displayed honestly,
    // even when no adapter consumes it.
    return integrationID.toLowerCase().replace(/[^a-z0-9._-]/g, "-").slice(0, 80) || "desconhecido";
  }

  private resolveAdapterID(providerID: string): string {
    return this.deps.registry.resolve(providerID, this.deps.settings.get()).id;
  }

  private vaultFingerprint(providerID: string): string | null {
    const secret = this.deps.vault.get(providerID);
    return secret ? fingerprintOf(providerID, secret) : null;
  }

  private isNew(credential: DetectedCredential): boolean {
    return !credential.alreadyImported && !credential.changed;
  }

  private countRemoved(records: ImportRecord[], credentials: CollectedCredential[]): number {
    const present = new Set(credentials.map((credential) => credential.providerID));
    let removed = 0;
    for (const record of records) {
      if (!present.has(record.providerID) && this.deps.vault.has(record.providerID)) removed += 1;
    }
    return removed;
  }

  private readImportRecords(): ImportRecord[] {
    const raw = this.deps.db.getState(IMPORTS_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const record = item as Partial<ImportRecord>;
        if (typeof record.providerID !== "string" || typeof record.fingerprint !== "string") return [];
        return [
          {
            providerID: record.providerID,
            fingerprint: record.fingerprint,
            label: typeof record.label === "string" ? record.label : record.providerID,
            masked: typeof record.masked === "string" ? record.masked : "—",
            importedAt: typeof record.importedAt === "string" ? record.importedAt : new Date().toISOString(),
          },
        ];
      });
    } catch {
      return [];
    }
  }

  private writeImportRecords(records: ImportRecord[]): void {
    this.deps.db.setState(IMPORTS_KEY, JSON.stringify(records.slice(0, 200)));
  }
}

function fingerprintOf(providerID: string, secret: string): string {
  return crypto.createHash("sha256").update(`${providerID}\u0000${secret}`).digest("hex").slice(0, 40);
}

function maskPreview(secret: string): string {
  if (secret.length <= 8) return `${secret.slice(0, 2)}${"•".repeat(6)}`;
  if (secret.length <= 16) return `${secret.slice(0, 4)}${"•".repeat(6)}${secret.slice(-2)}`;
  return `${secret.slice(0, 6)}${"•".repeat(8)}${secret.slice(-4)}`;
}

function providerLabel(providerID: string): string {
  const known: Record<string, string> = {
    openrouter: "OpenRouter",
    tokenharbor: "Token Harbor",
    groq: "Groq",
    google: "Google AI Studio",
    opencode: "OpenCode",
  };
  return known[providerID] ?? providerID;
}

function safeExists(target: string): boolean {
  try {
    return fs.existsSync(target);
  } catch {
    return false;
  }
}

function buildImportMessage(imported: number, updated: number, unchanged: number, failed: number, removed: number): string {
  const parts = [`${imported} nova(s)`, `${updated} atualizada(s)`, `${unchanged} sem alteração`];
  if (failed) parts.push(`${failed} falha(s)`);
  if (removed) parts.push(`${removed} ausente(s) na origem`);
  return `Importação concluída: ${parts.join(" · ")}.`;
}