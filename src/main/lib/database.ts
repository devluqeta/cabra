import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AccountFact,
  ActivityEvent,
  ActivityKind,
  AlertKind,
  AlertRecord,
  ProviderError,
  QuotaLimit,
  Reliability,
} from "../../shared/types";

export interface UsageRow {
  id: string;
  session_id: string;
  provider_id: string;
  model_id: string;
  variant: string | null;
  input_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  total_tokens: number;
  cost_usd: number;
  created_at: string;
  completed_at: string | null;
  imported_at: string;
}

export interface CatalogProviderRow {
  id: string;
  name: string;
  integration_id: string | null;
  package: string | null;
  base_url: string | null;
  activation: string;
  updated_at: string;
}

export interface CatalogModelRow {
  provider_id: string;
  model_id: string;
  name: string;
  family: string | null;
  status: string;
  enabled: number;
  context_limit: number | null;
  output_limit: number | null;
  cost_input: number | null;
  cost_output: number | null;
  updated_at: string;
}

export interface CredentialMetadataRow {
  provider_id: string;
  label: string;
  masked: string;
  source: string;
  updated_at: string;
}

export interface UsageAggregate {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  costUsd: number;
  lastUsedAt: string | null;
}

export interface AggregatedProviderRow {
  provider_id: string;
  requests: number;
  input_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  total_tokens: number;
  cost_usd: number;
  last_used_at: string | null;
}

export interface AggregatedModelRow extends AggregatedProviderRow {
  model_id: string;
}

export interface UsagePointRow {
  created_at: string;
  provider_id: string;
  model_id: string;
  input_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  total_tokens: number;
  cost_usd: number;
}

export interface HeaderEventRow {
  id: number;
  at: string;
  provider_id: string;
  model_id: string | null;
  status: number;
  headers: string;
  kind: string;
}

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: "initial-schema",
    sql: `
      CREATE TABLE IF NOT EXISTS usage_events (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL DEFAULT '',
        provider_id TEXT NOT NULL,
        model_id TEXT NOT NULL,
        variant TEXT,
        input_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        reasoning_tokens INTEGER NOT NULL DEFAULT 0,
        cache_read_tokens INTEGER NOT NULL DEFAULT 0,
        cache_write_tokens INTEGER NOT NULL DEFAULT 0,
        total_tokens INTEGER NOT NULL DEFAULT 0,
        cost_usd REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        completed_at TEXT,
        imported_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_usage_created ON usage_events(created_at);
      CREATE INDEX IF NOT EXISTS idx_usage_provider_created ON usage_events(provider_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_usage_model_created ON usage_events(provider_id, model_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_usage_session ON usage_events(session_id);

      CREATE TABLE IF NOT EXISTS catalog_providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        integration_id TEXT,
        package TEXT,
        base_url TEXT,
        activation TEXT NOT NULL DEFAULT 'auto',
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS catalog_models (
        provider_id TEXT NOT NULL,
        model_id TEXT NOT NULL,
        name TEXT NOT NULL,
        family TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        enabled INTEGER NOT NULL DEFAULT 1,
        context_limit INTEGER,
        output_limit INTEGER,
        cost_input REAL,
        cost_output REAL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (provider_id, model_id)
      );
      CREATE INDEX IF NOT EXISTS idx_catalog_models_provider ON catalog_models(provider_id);

      CREATE TABLE IF NOT EXISTS credentials (
        provider_id TEXT PRIMARY KEY,
        cipher BLOB NOT NULL,
        label TEXT NOT NULL,
        masked TEXT NOT NULL,
        source TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS activity (
        id TEXT PRIMARY KEY,
        at TEXT NOT NULL,
        kind TEXT NOT NULL,
        severity TEXT NOT NULL,
        title TEXT NOT NULL,
        detail TEXT,
        provider_id TEXT,
        model_id TEXT,
        session_id TEXT,
        source TEXT NOT NULL,
        metadata TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_activity_at ON activity(at);
      CREATE INDEX IF NOT EXISTS idx_activity_provider_at ON activity(provider_id, at);
      CREATE INDEX IF NOT EXISTS idx_activity_kind_at ON activity(kind, at);

      CREATE TABLE IF NOT EXISTS alerts (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        kind TEXT NOT NULL,
        severity TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        provider_id TEXT,
        model_id TEXT,
        limit_key TEXT,
        threshold REAL,
        occurrence_key TEXT NOT NULL UNIQUE,
        read INTEGER NOT NULL DEFAULT 0,
        dismissed INTEGER NOT NULL DEFAULT 0,
        native_shown INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_alerts_created ON alerts(created_at);
      CREATE INDEX IF NOT EXISTS idx_alerts_read ON alerts(read, dismissed);

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sync_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS quota_cache (
        provider_id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        observed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS header_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at TEXT NOT NULL,
        provider_id TEXT NOT NULL,
        model_id TEXT,
        status INTEGER NOT NULL,
        headers TEXT NOT NULL,
        kind TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_header_events_provider_at ON header_events(provider_id, at);
      CREATE INDEX IF NOT EXISTS idx_header_events_model_at ON header_events(provider_id, model_id, at);

      CREATE TABLE IF NOT EXISTS provider_errors (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL,
        at TEXT NOT NULL,
        status INTEGER,
        message TEXT NOT NULL,
        source TEXT NOT NULL,
        retry_after TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_provider_errors_provider_at ON provider_errors(provider_id, at);

      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    name: "activity-metadata-index",
    sql: `
      CREATE INDEX IF NOT EXISTS idx_usage_session_created ON usage_events(session_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_usage_provider_model_created ON usage_events(provider_id, model_id, created_at DESC);
    `,
  },
];

export class AppDatabase {
  readonly filePath: string;
  private readonly db: DatabaseSync;
  private closed = false;
  private readonly stmtCache = new Map<string, ReturnType<DatabaseSync["prepare"]>>();

  constructor(filePath: string) {
    this.filePath = filePath;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new DatabaseSync(filePath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA synchronous = NORMAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec("PRAGMA busy_timeout = 5000;");
    this.migrate();
  }

  private stmt(sql: string) {
    let statement = this.stmtCache.get(sql);
    if (!statement) {
      statement = this.db.prepare(sql);
      this.stmtCache.set(sql, statement);
    }
    return statement;
  }

  exec(sql: string): void {
    this.db.exec(sql);
  }

  private migrate(): void {
    this.db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL);`);
    const applied = new Set(
      (this.db.prepare("SELECT version FROM schema_migrations").all() as Array<{ version: number }>).map((row) => row.version),
    );
    for (const migration of MIGRATIONS) {
      if (applied.has(migration.version)) continue;
      this.transaction(() => {
        this.db.exec(migration.sql);
        this.db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(migration.version, migration.name, new Date().toISOString());
      });
    }
  }

  transaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE;");
    try {
      const result = fn();
      this.db.exec("COMMIT;");
      return result;
    } catch (error) {
      try {
        this.db.exec("ROLLBACK;");
      } catch {
        // ignore
      }
      throw error;
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.stmtCache.clear();
    this.db.close();
  }

  getMigrationCount(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM schema_migrations").get() as { count: number } | undefined;
    return row?.count ?? 0;
  }

  getTableCount(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .get() as { count: number } | undefined;
    return row?.count ?? 0;
  }

  getLastMigration(): string | null {
    const row = this.db.prepare("SELECT name || ' (v' || version || ')' AS name FROM schema_migrations ORDER BY version DESC LIMIT 1").get() as
      | { name: string }
      | undefined;
    return row?.name ?? null;
  }

  // -------------------------------------------------------------------------
  // Key/value helpers
  // -------------------------------------------------------------------------

  getState(key: string): string | null {
    const row = this.stmt("SELECT value FROM sync_state WHERE key = ?").get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  setState(key: string, value: string | number | null): void {
    this.stmt(
      "INSERT INTO sync_state (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    ).run(key, value === null ? "" : String(value), new Date().toISOString());
  }

  getSettingRow<T>(key: string, fallback: T): T {
    const row = this.stmt("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
    if (!row) return fallback;
    try {
      return JSON.parse(row.value) as T;
    } catch {
      return fallback;
    }
  }

  setSettingRow(key: string, value: unknown): void {
    this.stmt(
      "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    ).run(key, JSON.stringify(value), new Date().toISOString());
  }

  // -------------------------------------------------------------------------
  // Credentials
  // -------------------------------------------------------------------------

  upsertCredential(providerID: string, cipher: Uint8Array, label: string, masked: string, source: string): void {
    this.stmt(
      `INSERT INTO credentials (provider_id, cipher, label, masked, source, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(provider_id) DO UPDATE SET cipher = excluded.cipher, label = excluded.label, masked = excluded.masked, source = excluded.source, updated_at = excluded.updated_at`,
    ).run(providerID, cipher, label, masked, source, new Date().toISOString());
  }

  getCredentialCipher(providerID: string): { cipher: Uint8Array; label: string; masked: string; source: string; updatedAt: string } | null {
    const row = this.stmt("SELECT cipher, label, masked, source, updated_at FROM credentials WHERE provider_id = ?").get(providerID) as
      | { cipher: Uint8Array; label: string; masked: string; source: string; updated_at: string }
      | undefined;
    if (!row) return null;
    return { cipher: row.cipher, label: row.label, masked: row.masked, source: row.source, updatedAt: row.updated_at };
  }

  listCredentialMetadata(): CredentialMetadataRow[] {
    return this.db
      .prepare("SELECT provider_id, label, masked, source, updated_at FROM credentials ORDER BY provider_id")
      .all() as unknown as CredentialMetadataRow[];
  }

  deleteCredential(providerID: string): boolean {
    const result = this.stmt("DELETE FROM credentials WHERE provider_id = ?").run(providerID);
    return Number(result.changes) > 0;
  }

  // -------------------------------------------------------------------------
  // Catalog
  // -------------------------------------------------------------------------

  replaceCatalogProviders(providers: Array<Omit<CatalogProviderRow, "updated_at">>): void {
    const at = new Date().toISOString();
    const statement = this.stmt(
      `INSERT INTO catalog_providers (id, name, integration_id, package, base_url, activation, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, integration_id = excluded.integration_id, package = excluded.package, base_url = excluded.base_url, activation = excluded.activation, updated_at = excluded.updated_at`,
    );
    this.transaction(() => {
      for (const provider of providers) {
        statement.run(provider.id, provider.name, provider.integration_id, provider.package, provider.base_url, provider.activation, at);
      }
    });
  }

  replaceCatalogModels(providerID: string, models: Array<Omit<CatalogModelRow, "updated_at" | "provider_id">>): void {
    const at = new Date().toISOString();
    const insert = this.stmt(
      `INSERT OR REPLACE INTO catalog_models (provider_id, model_id, name, family, status, enabled, context_limit, output_limit, cost_input, cost_output, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    this.transaction(() => {
      this.stmt("DELETE FROM catalog_models WHERE provider_id = ?").run(providerID);
      for (const model of models) {
        insert.run(
          providerID,
          model.model_id,
          model.name,
          model.family,
          model.status,
          model.enabled,
          model.context_limit,
          model.output_limit,
          model.cost_input,
          model.cost_output,
          at,
        );
      }
    });
  }

  listCatalogProviders(): CatalogProviderRow[] {
    return this.db.prepare("SELECT * FROM catalog_providers ORDER BY name").all() as unknown as CatalogProviderRow[];
  }

  listCatalogModels(providerID?: string): CatalogModelRow[] {
    if (providerID) return this.db.prepare("SELECT * FROM catalog_models WHERE provider_id = ? ORDER BY name").all(providerID) as unknown as CatalogModelRow[];
    return this.db.prepare("SELECT * FROM catalog_models ORDER BY name").all() as unknown as CatalogModelRow[];
  }

  // -------------------------------------------------------------------------
  // Usage
  // -------------------------------------------------------------------------

  upsertUsageEvents(rows: Array<Omit<UsageRow, "imported_at">>): { inserted: number; updated: number } {
    if (rows.length === 0) return { inserted: 0, updated: 0 };
    const importedAt = new Date().toISOString();
    const select = this.stmt("SELECT id FROM usage_events WHERE id = ?");
    const statement = this.stmt(
      `INSERT INTO usage_events (id, session_id, provider_id, model_id, variant, input_tokens, output_tokens, reasoning_tokens, cache_read_tokens, cache_write_tokens, total_tokens, cost_usd, created_at, completed_at, imported_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         session_id = excluded.session_id,
         provider_id = excluded.provider_id,
         model_id = excluded.model_id,
         variant = excluded.variant,
         input_tokens = excluded.input_tokens,
         output_tokens = excluded.output_tokens,
         reasoning_tokens = excluded.reasoning_tokens,
         cache_read_tokens = excluded.cache_read_tokens,
         cache_write_tokens = excluded.cache_write_tokens,
         total_tokens = excluded.total_tokens,
         cost_usd = excluded.cost_usd,
         created_at = excluded.created_at,
         completed_at = excluded.completed_at,
         imported_at = excluded.imported_at`,
    );
    let inserted = 0;
    let updated = 0;
    this.transaction(() => {
      for (const row of rows) {
        const exists = select.get(row.id) !== undefined;
        statement.run(
          row.id,
          row.session_id,
          row.provider_id,
          row.model_id,
          row.variant,
          row.input_tokens,
          row.output_tokens,
          row.reasoning_tokens,
          row.cache_read_tokens,
          row.cache_write_tokens,
          row.total_tokens,
          row.cost_usd,
          row.created_at,
          row.completed_at,
          importedAt,
        );
        if (exists) updated += 1;
        else inserted += 1;
      }
    });
    return { inserted, updated };
  }

  getUsageRows(fromISO: string, toISO: string, providerID?: string, modelID?: string, sessionID?: string): UsageRow[] {
    const where = ["created_at >= ?", "created_at <= ?"];
    const params: Array<string | number> = [fromISO, toISO];
    if (providerID) {
      where.push("provider_id = ?");
      params.push(providerID);
    }
    if (modelID) {
      where.push("model_id = ?");
      params.push(modelID);
    }
    if (sessionID) {
      where.push("session_id = ?");
      params.push(sessionID);
    }
    const sql = `SELECT * FROM usage_events WHERE ${where.join(" AND ")} ORDER BY created_at ASC`;
    return this.db.prepare(sql).all(...params) as unknown as UsageRow[];
  }

  getUsageCount(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM usage_events").get() as { count: number } | undefined;
    return row?.count ?? 0;
  }

  getUsageAggregate(fromISO: string, toISO: string, providerID?: string, modelID?: string): UsageAggregate {
    const where = ["created_at >= ?", "created_at <= ?"];
    const params: string[] = [fromISO, toISO];
    if (providerID) {
      where.push("provider_id = ?");
      params.push(providerID);
    }
    if (modelID) {
      where.push("model_id = ?");
      params.push(modelID);
    }
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS requests,
                COALESCE(SUM(input_tokens), 0) AS input_tokens,
                COALESCE(SUM(output_tokens), 0) AS output_tokens,
                COALESCE(SUM(reasoning_tokens), 0) AS reasoning_tokens,
                COALESCE(SUM(cache_read_tokens), 0) AS cache_read_tokens,
                COALESCE(SUM(cache_write_tokens), 0) AS cache_write_tokens,
                COALESCE(SUM(total_tokens), 0) AS total_tokens,
                COALESCE(SUM(cost_usd), 0) AS cost_usd,
                MAX(created_at) AS last_used_at
         FROM usage_events WHERE ${where.join(" AND ")}`,
      )
      .get(...params) as
      | {
          requests: number;
          input_tokens: number;
          output_tokens: number;
          reasoning_tokens: number;
          cache_read_tokens: number;
          cache_write_tokens: number;
          total_tokens: number;
          cost_usd: number;
          last_used_at: string | null;
        }
      | undefined;
    return {
      requests: row?.requests ?? 0,
      inputTokens: row?.input_tokens ?? 0,
      outputTokens: row?.output_tokens ?? 0,
      reasoningTokens: row?.reasoning_tokens ?? 0,
      cacheReadTokens: row?.cache_read_tokens ?? 0,
      cacheWriteTokens: row?.cache_write_tokens ?? 0,
      totalTokens: row?.total_tokens ?? 0,
      costUsd: row?.cost_usd ?? 0,
      lastUsedAt: row?.last_used_at ?? null,
    };
  }

  getUsageByProvider(fromISO: string, toISO: string): AggregatedProviderRow[] {
    return this.db
      .prepare(
        `SELECT provider_id,
                COUNT(*) AS requests,
                COALESCE(SUM(input_tokens), 0) AS input_tokens,
                COALESCE(SUM(output_tokens), 0) AS output_tokens,
                COALESCE(SUM(reasoning_tokens), 0) AS reasoning_tokens,
                COALESCE(SUM(cache_read_tokens), 0) AS cache_read_tokens,
                COALESCE(SUM(cache_write_tokens), 0) AS cache_write_tokens,
                COALESCE(SUM(total_tokens), 0) AS total_tokens,
                COALESCE(SUM(cost_usd), 0) AS cost_usd,
                MAX(created_at) AS last_used_at
         FROM usage_events WHERE created_at >= ? AND created_at <= ?
         GROUP BY provider_id ORDER BY total_tokens DESC`,
      )
      .all(fromISO, toISO) as unknown as AggregatedProviderRow[];
  }

  getUsageByModel(fromISO: string, toISO: string): AggregatedModelRow[] {
    return this.db
      .prepare(
        `SELECT provider_id, model_id,
                COUNT(*) AS requests,
                COALESCE(SUM(input_tokens), 0) AS input_tokens,
                COALESCE(SUM(output_tokens), 0) AS output_tokens,
                COALESCE(SUM(reasoning_tokens), 0) AS reasoning_tokens,
                COALESCE(SUM(cache_read_tokens), 0) AS cache_read_tokens,
                COALESCE(SUM(cache_write_tokens), 0) AS cache_write_tokens,
                COALESCE(SUM(total_tokens), 0) AS total_tokens,
                COALESCE(SUM(cost_usd), 0) AS cost_usd,
                MAX(created_at) AS last_used_at
         FROM usage_events WHERE created_at >= ? AND created_at <= ?
         GROUP BY provider_id, model_id ORDER BY total_tokens DESC`,
      )
      .all(fromISO, toISO) as unknown as AggregatedModelRow[];
  }

  getUsagePoints(fromISO: string, toISO: string, providerID?: string, modelID?: string): UsagePointRow[] {
    const where = ["created_at >= ?", "created_at <= ?"];
    const params: string[] = [fromISO, toISO];
    if (providerID) {
      where.push("provider_id = ?");
      params.push(providerID);
    }
    if (modelID) {
      where.push("model_id = ?");
      params.push(modelID);
    }
    return this.db
      .prepare(
        `SELECT created_at, provider_id, model_id, input_tokens, output_tokens, reasoning_tokens,
                cache_read_tokens, cache_write_tokens, total_tokens, cost_usd
         FROM usage_events WHERE ${where.join(" AND ")} ORDER BY created_at ASC`,
      )
      .all(...params) as unknown as UsagePointRow[];
  }

  getObservedProviders(): Array<{ provider_id: string; last_used_at: string; total_tokens: number; requests: number }> {
    return this.db
      .prepare(
        `SELECT provider_id, MAX(created_at) AS last_used_at, SUM(total_tokens) AS total_tokens, COUNT(*) AS requests
         FROM usage_events GROUP BY provider_id ORDER BY last_used_at DESC`,
      )
      .all() as unknown as Array<{ provider_id: string; last_used_at: string; total_tokens: number; requests: number }>;
  }

  getObservedModels(providerID?: string): Array<{ provider_id: string; model_id: string; last_used_at: string; total_tokens: number; requests: number }> {
    const sql = `SELECT provider_id, model_id, MAX(created_at) AS last_used_at, SUM(total_tokens) AS total_tokens, COUNT(*) AS requests
      FROM usage_events ${providerID ? "WHERE provider_id = ?" : ""} GROUP BY provider_id, model_id ORDER BY last_used_at DESC`;
    const statement = this.db.prepare(sql);
    return (providerID ? statement.all(providerID) : statement.all()) as unknown as Array<{
      provider_id: string;
      model_id: string;
      last_used_at: string;
      total_tokens: number;
      requests: number;
    }>;
  }

  getLatestSessionModel(sessionID: string): { provider_id: string; model_id: string; created_at: string } | null {
    const row = this.db
      .prepare("SELECT provider_id, model_id, created_at FROM usage_events WHERE session_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(sessionID) as { provider_id: string; model_id: string; created_at: string } | undefined;
    return row ?? null;
  }

  getLatestUsageAt(): string | null {
    const row = this.db.prepare("SELECT MAX(created_at) AS at FROM usage_events").get() as { at: string | null } | undefined;
    return row?.at ?? null;
  }

  getSessionsForModel(providerID: string, modelID: string, sinceISO: string, limit = 20): Array<{
    session_id: string;
    requests: number;
    total_tokens: number;
    cost_usd: number;
    first_used_at: string;
    last_used_at: string;
  }> {
    return this.db
      .prepare(
        `SELECT session_id, COUNT(*) AS requests, SUM(total_tokens) AS total_tokens, SUM(cost_usd) AS cost_usd, MIN(created_at) AS first_used_at, MAX(created_at) AS last_used_at
         FROM usage_events WHERE provider_id = ? AND model_id = ? AND created_at >= ? GROUP BY session_id ORDER BY last_used_at DESC LIMIT ?`,
      )
      .all(providerID, modelID, sinceISO, limit) as unknown as Array<{
      session_id: string;
      requests: number;
      total_tokens: number;
      cost_usd: number;
      first_used_at: string;
      last_used_at: string;
    }>;
  }

  deleteUsageBefore(iso: string): number {
    const result = this.stmt("DELETE FROM usage_events WHERE created_at < ?").run(iso);
    return Number(result.changes);
  }

  listRecentSessions(limit = 40): Array<{
    session_id: string;
    provider_id: string;
    model_id: string;
    requests: number;
    input_tokens: number;
    output_tokens: number;
    reasoning_tokens: number;
    cache_read_tokens: number;
    cache_write_tokens: number;
    total_tokens: number;
    cost_usd: number;
    first_used_at: string;
    last_used_at: string;
  }> {
    return this.db
      .prepare(
        `SELECT session_id, provider_id, model_id, requests, input_tokens, output_tokens, reasoning_tokens,
                cache_read_tokens, cache_write_tokens, total_tokens, cost_usd, first_used_at, last_used_at
         FROM (
           SELECT session_id, provider_id, model_id,
                  COUNT(*) OVER w AS requests,
                  SUM(input_tokens) OVER w AS input_tokens,
                  SUM(output_tokens) OVER w AS output_tokens,
                  SUM(reasoning_tokens) OVER w AS reasoning_tokens,
                  SUM(cache_read_tokens) OVER w AS cache_read_tokens,
                  SUM(cache_write_tokens) OVER w AS cache_write_tokens,
                  SUM(total_tokens) OVER w AS total_tokens,
                  SUM(cost_usd) OVER w AS cost_usd,
                  MIN(created_at) OVER w AS first_used_at,
                  MAX(created_at) OVER w AS last_used_at,
                  ROW_NUMBER() OVER (PARTITION BY session_id ORDER BY created_at DESC) AS rn
           FROM usage_events
           WHERE session_id IS NOT NULL AND session_id <> ''
           WINDOW w AS (PARTITION BY session_id)
         )
         WHERE rn = 1
         ORDER BY last_used_at DESC
         LIMIT ?`,
      )
      .all(Math.max(1, Math.min(200, limit))) as unknown as Array<{
      session_id: string;
      provider_id: string;
      model_id: string;
      requests: number;
      input_tokens: number;
      output_tokens: number;
      reasoning_tokens: number;
      cache_read_tokens: number;
      cache_write_tokens: number;
      total_tokens: number;
      cost_usd: number;
      first_used_at: string;
      last_used_at: string;
    }>;
  }

  clearUsage(): void {
    this.db.exec("DELETE FROM usage_events;");
    this.db.exec("DELETE FROM activity WHERE kind IN ('usage','model.selected','session');");
  }

  // -------------------------------------------------------------------------
  // Activity
  // -------------------------------------------------------------------------

  insertActivity(event: ActivityEvent): void {
    this.stmt(
      `INSERT OR IGNORE INTO activity (id, at, kind, severity, title, detail, provider_id, model_id, session_id, source, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      event.id,
      event.at,
      event.kind,
      event.severity,
      event.title,
      event.detail ?? null,
      event.providerID ?? null,
      event.modelID ?? null,
      event.sessionID ?? null,
      event.source,
      event.metadata ? JSON.stringify(event.metadata) : null,
    );
  }

  listActivity(query: {
    limit?: number;
    providerID?: string;
    modelID?: string;
    kind?: ActivityKind;
    severity?: string;
    from?: string;
    to?: string;
    sessionID?: string;
  }): ActivityEvent[] {
    const where: string[] = [];
    const params: Array<string | number> = [];
    if (query.providerID) {
      where.push("provider_id = ?");
      params.push(query.providerID);
    }
    if (query.modelID) {
      where.push("model_id = ?");
      params.push(query.modelID);
    }
    if (query.kind) {
      where.push("kind = ?");
      params.push(query.kind);
    }
    if (query.severity) {
      where.push("severity = ?");
      params.push(query.severity);
    }
    if (query.from) {
      where.push("at >= ?");
      params.push(query.from);
    }
    if (query.to) {
      where.push("at <= ?");
      params.push(query.to);
    }
    if (query.sessionID) {
      where.push("session_id = ?");
      params.push(query.sessionID);
    }
    const limit = Math.max(1, Math.min(1000, query.limit ?? 200));
    params.push(limit);
    const sql = `SELECT * FROM activity ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY at DESC LIMIT ?`;
    const rows = this.db.prepare(sql).all(...params) as unknown as Array<{
      id: string;
      at: string;
      kind: ActivityKind;
      severity: ActivityEvent["severity"];
      title: string;
      detail: string | null;
      provider_id: string | null;
      model_id: string | null;
      session_id: string | null;
      source: ActivityEvent["source"];
      metadata: string | null;
    }>;
    return rows.map((row) => ({
      id: row.id,
      at: row.at,
      kind: row.kind,
      severity: row.severity,
      title: row.title,
      detail: row.detail ?? undefined,
      providerID: row.provider_id ?? undefined,
      modelID: row.model_id ?? undefined,
      sessionID: row.session_id ?? undefined,
      source: row.source,
      metadata: row.metadata ? (JSON.parse(row.metadata) as ActivityEvent["metadata"]) : undefined,
    }));
  }

  deleteActivityBefore(iso: string): number {
    const result = this.stmt("DELETE FROM activity WHERE at < ?").run(iso);
    return Number(result.changes);
  }

  // -------------------------------------------------------------------------
  // Alerts
  // -------------------------------------------------------------------------

  insertAlert(alert: AlertRecord): AlertRecord | null {
    const result = this.stmt(
      `INSERT OR IGNORE INTO alerts (id, created_at, kind, severity, title, message, provider_id, model_id, limit_key, threshold, occurrence_key, read, dismissed, native_shown)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      alert.id,
      alert.createdAt,
      alert.kind,
      alert.severity,
      alert.title,
      alert.message,
      alert.providerID ?? null,
      alert.modelID ?? null,
      alert.limitKey ?? null,
      alert.threshold ?? null,
      alert.occurrenceKey,
      alert.read ? 1 : 0,
      alert.dismissed ? 1 : 0,
      alert.nativeShown ? 1 : 0,
    );
    if (Number(result.changes) === 0) return null;
    return this.getAlertById(alert.id);
  }

  getAlertById(id: string): AlertRecord | null {
    const row = this.db.prepare("SELECT * FROM alerts WHERE id = ?").get(id) as AlertRow | undefined;
    return row ? mapAlert(row) : null;
  }

  listAlerts(limit = 200): AlertRecord[] {
    return (this.db.prepare("SELECT * FROM alerts ORDER BY created_at DESC LIMIT ?").all(limit) as unknown as AlertRow[]).map(mapAlert);
  }

  unreadAlertCount(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM alerts WHERE read = 0 AND dismissed = 0").get() as { count: number } | undefined;
    return row?.count ?? 0;
  }

  markAlertsRead(ids?: string[]): void {
    if (!ids || ids.length === 0) {
      this.db.exec("UPDATE alerts SET read = 1;");
      return;
    }
    const statement = this.stmt("UPDATE alerts SET read = 1 WHERE id = ?");
    this.transaction(() => {
      for (const id of ids) statement.run(id);
    });
  }

  markAlertNativeShown(id: string): void {
    this.stmt("UPDATE alerts SET native_shown = 1 WHERE id = ?").run(id);
  }

  clearAlerts(): void {
    this.db.exec("DELETE FROM alerts;");
  }

  // -------------------------------------------------------------------------
  // Quota snapshots & header telemetry
  // -------------------------------------------------------------------------

  saveQuotaSnapshot(snapshot: {
    providerID: string;
    limits: QuotaLimit[];
    accountFacts: AccountFact[];
    freeModelIDs: string[];
    reliability: Reliability;
    notes: string[];
    observedAt: string;
  }): void {
    this.stmt(
      "INSERT INTO quota_cache (provider_id, payload, observed_at) VALUES (?, ?, ?) ON CONFLICT(provider_id) DO UPDATE SET payload = excluded.payload, observed_at = excluded.observed_at",
    ).run(snapshot.providerID, JSON.stringify(snapshot), snapshot.observedAt);
  }

  loadQuotaSnapshots(): Array<{
    providerID: string;
    limits: QuotaLimit[];
    accountFacts: AccountFact[];
    freeModelIDs: string[];
    reliability: Reliability;
    notes: string[];
    observedAt: string;
  }> {
    const rows = this.db.prepare("SELECT provider_id, payload, observed_at FROM quota_cache").all() as unknown as Array<{
      provider_id: string;
      payload: string;
      observed_at: string;
    }>;
    const out: Array<{
      providerID: string;
      limits: QuotaLimit[];
      accountFacts: AccountFact[];
      freeModelIDs: string[];
      reliability: Reliability;
      notes: string[];
      observedAt: string;
    }> = [];
    for (const row of rows) {
      try {
        const payload = JSON.parse(row.payload) as {
          links?: unknown;
          limits?: QuotaLimit[];
          accountFacts?: AccountFact[];
          freeModelIDs?: string[];
          reliability?: Reliability;
          notes?: string[];
        };
        out.push({
          providerID: row.provider_id,
          limits: payload.limits ?? [],
          accountFacts: payload.accountFacts ?? [],
          freeModelIDs: payload.freeModelIDs ?? [],
          reliability: payload.reliability ?? "unavailable",
          notes: payload.notes ?? [],
          observedAt: row.observed_at,
        });
      } catch {
        // ignore corrupt cache rows
      }
    }
    return out;
  }

  insertHeaderEvent(event: { at: string; providerID: string; modelID?: string; status: number; headers: Record<string, string>; kind: string }): void {
    this.stmt("INSERT INTO header_events (at, provider_id, model_id, status, headers, kind) VALUES (?, ?, ?, ?, ?, ?)").run(
      event.at,
      event.providerID,
      event.modelID ?? null,
      event.status,
      JSON.stringify(event.headers),
      event.kind,
    );
  }

  listHeaderEvents(providerID: string, sinceISO: string, limit = 200): HeaderEventRow[] {
    return this.db
      .prepare("SELECT * FROM header_events WHERE provider_id = ? AND at >= ? ORDER BY at DESC LIMIT ?")
      .all(providerID, sinceISO, limit) as unknown as HeaderEventRow[];
  }

  latestHeaderEventsByModel(providerID: string, sinceISO: string): HeaderEventRow[] {
    return this.db
      .prepare(
        `SELECT h.* FROM header_events h
         JOIN (SELECT model_id, MAX(id) AS max_id FROM header_events WHERE provider_id = ? AND at >= ? AND model_id IS NOT NULL GROUP BY model_id) latest
           ON h.id = latest.max_id`,
      )
      .all(providerID, sinceISO) as unknown as HeaderEventRow[];
  }

  getHeaderEventCount(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM header_events").get() as { count: number } | undefined;
    return row?.count ?? 0;
  }

  deleteHeaderEventsBefore(iso: string): number {
    const result = this.stmt("DELETE FROM header_events WHERE at < ?").run(iso);
    return Number(result.changes);
  }

  // -------------------------------------------------------------------------
  // Provider errors
  // -------------------------------------------------------------------------

  insertProviderError(error: ProviderError & { providerID?: string }): void {
    this.stmt("INSERT INTO provider_errors (id, provider_id, at, status, message, source, retry_after) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
      error.id,
      error.providerID ?? "",
      error.at,
      error.status ?? null,
      error.message,
      error.source,
      error.retryAfter ?? null,
    );
    this.db.exec("DELETE FROM provider_errors WHERE id NOT IN (SELECT id FROM provider_errors ORDER BY at DESC LIMIT 500);");
  }

  listProviderErrors(providerID: string, limit = 8): ProviderError[] {
    return (this.db.prepare("SELECT * FROM provider_errors WHERE provider_id = ? ORDER BY at DESC LIMIT ?").all(providerID, limit) as unknown as Array<{
      id: string;
      at: string;
      status: number | null;
      message: string;
      source: string;
      retry_after: string | null;
    }>).map((row) => ({
      id: row.id,
      at: row.at,
      status: row.status ?? undefined,
      message: row.message,
      source: row.source,
      retryAfter: row.retry_after ?? undefined,
    }));
  }

  deleteProviderErrorsBefore(iso: string): number {
    const result = this.stmt("DELETE FROM provider_errors WHERE at < ?").run(iso);
    return Number(result.changes);
  }
}

interface AlertRow {
  id: string;
  created_at: string;
  kind: AlertKind;
  severity: AlertRecord["severity"];
  title: string;
  message: string;
  provider_id: string | null;
  model_id: string | null;
  limit_key: string | null;
  threshold: number | null;
  occurrence_key: string;
  read: number;
  dismissed: number;
  native_shown: number;
}

function mapAlert(row: AlertRow): AlertRecord {
  return {
    id: row.id,
    createdAt: row.created_at,
    kind: row.kind,
    severity: row.severity,
    title: row.title,
    message: row.message,
    providerID: row.provider_id ?? undefined,
    modelID: row.model_id ?? undefined,
    limitKey: row.limit_key ?? undefined,
    threshold: row.threshold ?? undefined,
    occurrenceKey: row.occurrence_key,
    read: Boolean(row.read),
    dismissed: Boolean(row.dismissed),
    nativeShown: Boolean(row.native_shown),
  };
}
