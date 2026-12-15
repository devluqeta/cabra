import crypto from "node:crypto";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { UsageRow } from "../lib/database";
import type { AppDatabase } from "../lib/database";
import type { Logger } from "../lib/logger";
import { safeErrorMessage } from "../lib/errors";

export interface ImportResult {
  ok: boolean;
  dbFound: boolean;
  dbReadable: boolean;
  message: string;
  inserted: number;
  updated: number;
  scanned: number;
  totalRows: number;
  cursorAt: string | null;
  tookMs: number;
}

interface RawUsageMessage {
  rowid: number;
  id: string;
  session_id: string;
  type: string;
  time_created: number;
  time_updated: number;
  provider_id: string | null;
  model_id: string | null;
  variant: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  reasoning_tokens: number | null;
  cache_read: number | null;
  cache_write: number | null;
  cost: number | null;
  created: number | null;
  completed: number | null;
}

const PAGE_SIZE = 500;
const CURSOR_TIME = "opencode.db.cursor-time";
const CURSOR_ID = "opencode.db.cursor-id";
const LAST_FULL = "opencode.db.last-full";

const USAGE_COLUMNS = `
  sm.rowid AS rowid,
  sm.id AS id,
  sm.session_id AS session_id,
  sm.type AS type,
  sm.time_created AS time_created,
  sm.time_updated AS time_updated,
  json_extract(sm.data, '$.model.providerID') AS provider_id,
  json_extract(sm.data, '$.model.id') AS model_id,
  json_extract(sm.data, '$.model.variant') AS variant,
  json_extract(sm.data, '$.tokens.input') AS input_tokens,
  json_extract(sm.data, '$.tokens.output') AS output_tokens,
  json_extract(sm.data, '$.tokens.reasoning') AS reasoning_tokens,
  json_extract(sm.data, '$.tokens.cache.read') AS cache_read,
  json_extract(sm.data, '$.tokens.cache.write') AS cache_write,
  json_extract(sm.data, '$.cost') AS cost,
  json_extract(sm.data, '$.time.created') AS created,
  json_extract(sm.data, '$.time.completed') AS completed
`;

export class OpenCodeImporter {
  constructor(
    private readonly db: AppDatabase,
    private readonly databasePath: string,
    private readonly logger: Logger,
  ) {}

  getLastCursorAt(): string | null {
    const time = this.db.getState(CURSOR_TIME);
    return time ? new Date(Number(time)).toISOString() : null;
  }

  getLastFullAt(): string | null {
    return this.db.getState(LAST_FULL);
  }

  probeSource(): { found: boolean; readable: boolean; assistantMessages: number; message: string } {
    if (!fs.existsSync(this.databasePath)) {
      return { found: false, readable: false, assistantMessages: 0, message: "Banco histórico do OpenCode não encontrado." };
    }
    let external: DatabaseSync | null = null;
    try {
      external = new DatabaseSync(this.databasePath, { readOnly: true });
      external.exec("PRAGMA busy_timeout = 2000;");
      const table = external
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'session_message'")
        .get() as { name: string } | undefined;
      if (!table) {
        return { found: true, readable: false, assistantMessages: 0, message: "Tabela session_message ausente." };
      }
      const row = external
        .prepare("SELECT COUNT(*) AS count FROM session_message WHERE type IN ('assistant','compaction') AND json_valid(data) AND json_extract(data, '$.tokens') IS NOT NULL")
        .get() as { count: number } | undefined;
      return {
        found: true,
        readable: true,
        assistantMessages: row?.count ?? 0,
        message: "Banco histórico do OpenCode legível em modo somente leitura.",
      };
    } catch (error) {
      return { found: true, readable: false, assistantMessages: 0, message: safeErrorMessage(error) };
    } finally {
      try {
        external?.close();
      } catch {
        // ignore
      }
    }
  }

  async importOnce(options?: { full?: boolean; storeSessionIDs?: boolean; retentionDays?: number }): Promise<ImportResult> {
    const started = Date.now();
    if (!fs.existsSync(this.databasePath)) {
      return {
        ok: false,
        dbFound: false,
        dbReadable: false,
        message: "Banco histórico do OpenCode não encontrado.",
        inserted: 0,
        updated: 0,
        scanned: 0,
        totalRows: this.db.getUsageCount(),
        cursorAt: this.getLastCursorAt(),
        tookMs: Date.now() - started,
      };
    }
    let external: DatabaseSync | null = null;
    try {
      external = new DatabaseSync(this.databasePath, { readOnly: true });
      external.exec("PRAGMA busy_timeout = 3000;");
      const exists = external
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'session_message'")
        .get() as { name: string } | undefined;
      if (!exists) {
        return {
          ok: false,
          dbFound: true,
          dbReadable: false,
          message: "Banco do OpenCode encontrado, mas sem a tabela session_message.",
          inserted: 0,
          updated: 0,
          scanned: 0,
          totalRows: this.db.getUsageCount(),
          cursorAt: this.getLastCursorAt(),
          tookMs: Date.now() - started,
        };
      }

      const full = options?.full === true || !this.db.getState(CURSOR_TIME);
      const storeSessionIDs = options?.storeSessionIDs !== false;
      const rows = full ? this.scanFull(external) : this.scanIncremental(external);
      const usageRows: Array<Omit<UsageRow, "imported_at">> = [];
      let scanned = 0;
      for (const row of rows) {
        scanned += 1;
        const mapped = mapRow(row, storeSessionIDs);
        if (mapped) usageRows.push(mapped);
      }
      const result = this.db.upsertUsageEvents(usageRows);

      if (full) {
        const cursor = external
          .prepare("SELECT time_updated, id FROM session_message WHERE type IN ('assistant','compaction') ORDER BY time_updated DESC, id DESC LIMIT 1")
          .get() as { time_updated: number; id: string } | undefined;
        if (cursor) {
          this.db.setState(CURSOR_TIME, cursor.time_updated);
          this.db.setState(CURSOR_ID, cursor.id);
        }
        this.db.setState(LAST_FULL, new Date().toISOString());
      } else if (rows.length) {
        const maxTime = Math.max(...rows.map((row) => row.time_updated));
        const maxRow = rows.filter((row) => row.time_updated === maxTime).sort((a, b) => b.id.localeCompare(a.id))[0];
        const previous = Number(this.db.getState(CURSOR_TIME) ?? 0);
        if (maxTime > previous) {
          this.db.setState(CURSOR_TIME, maxTime);
          this.db.setState(CURSOR_ID, maxRow?.id ?? "");
        }
      }

      const retentionDays = options?.retentionDays ?? 365;
      if (retentionDays > 0) {
        const cutoff = new Date(Date.now() - retentionDays * 86_400_000).toISOString();
        this.db.deleteUsageBefore(cutoff);
        this.db.deleteHeaderEventsBefore(cutoff);
        this.db.deleteActivityBefore(cutoff);
        this.db.deleteProviderErrorsBefore(cutoff);
      }

      const totalRows = this.db.getUsageCount();
      this.logger.info("Importação de uso do OpenCode concluída", {
        full,
        scanned,
        inserted: result.inserted,
        updated: result.updated,
        totalRows,
        ms: Date.now() - started,
      });
      return {
        ok: true,
        dbFound: true,
        dbReadable: true,
        message: full ? "Histórico completo reconciliado." : "Uso incremental importado.",
        inserted: result.inserted,
        updated: result.updated,
        scanned,
        totalRows,
        cursorAt: this.getLastCursorAt(),
        tookMs: Date.now() - started,
      };
    } catch (error) {
      const message = safeErrorMessage(error);
      this.logger.warn("Falha ao importar uso do OpenCode", { error: message });
      return {
        ok: false,
        dbFound: true,
        dbReadable: false,
        message,
        inserted: 0,
        updated: 0,
        scanned: 0,
        totalRows: this.db.getUsageCount(),
        cursorAt: this.getLastCursorAt(),
        tookMs: Date.now() - started,
      };
    } finally {
      try {
        external?.close();
      } catch {
        // ignore
      }
    }
  }

  private scanFull(external: DatabaseSync): RawUsageMessage[] {
    const rows: RawUsageMessage[] = [];
    let cursor = 0;
    for (;;) {
      const page = external
        .prepare(
          `SELECT ${USAGE_COLUMNS}
           FROM session_message sm
           WHERE sm.rowid > ?
             AND sm.type IN ('assistant','compaction')
             AND json_valid(sm.data)
             AND json_extract(sm.data, '$.tokens') IS NOT NULL
           ORDER BY sm.rowid ASC LIMIT ?`,
        )
        .all(cursor, PAGE_SIZE) as unknown as RawUsageMessage[];
      if (!page.length) break;
      rows.push(...page);
      cursor = page[page.length - 1].rowid;
      if (page.length < PAGE_SIZE) break;
    }
    return rows;
  }

  private scanIncremental(external: DatabaseSync): RawUsageMessage[] {
    const cursorTime = Number(this.db.getState(CURSOR_TIME) ?? 0);
    const cursorId = this.db.getState(CURSOR_ID) ?? "";
    const rows: RawUsageMessage[] = [];
    let time = cursorTime;
    let id = cursorId;
    for (;;) {
      const page = external
        .prepare(
          `SELECT ${USAGE_COLUMNS}
           FROM session_message sm
           WHERE sm.type IN ('assistant','compaction')
             AND json_valid(sm.data)
             AND json_extract(sm.data, '$.tokens') IS NOT NULL
             AND (sm.time_updated > ? OR (sm.time_updated = ? AND sm.id > ?))
           ORDER BY sm.time_updated ASC, sm.id ASC LIMIT ?`,
        )
        .all(time, time, id, PAGE_SIZE) as unknown as RawUsageMessage[];
      if (!page.length) break;
      rows.push(...page);
      const last = page[page.length - 1];
      time = last.time_updated;
      id = last.id;
      if (page.length < PAGE_SIZE) break;
      if (rows.length > 20_000) break;
    }
    return rows;
  }
}

function mapRow(row: RawUsageMessage, storeSessionIDs: boolean): Omit<UsageRow, "imported_at"> | null {
  if (!row.provider_id || !row.model_id) return null;
  const input = integer(row.input_tokens);
  const output = integer(row.output_tokens);
  const reasoning = integer(row.reasoning_tokens);
  const cacheRead = integer(row.cache_read);
  const cacheWrite = integer(row.cache_write);
  const total = input + output + reasoning;
  const createdMs = validMs(row.created) ? row.created : validMs(row.time_created) ? row.time_created : Date.now();
  const completedMs = validMs(row.completed) ? row.completed : null;
  const session = storeSessionIDs ? String(row.session_id ?? "") : hashSession(String(row.session_id ?? ""));
  return {
    id: String(row.id),
    session_id: session,
    provider_id: String(row.provider_id),
    model_id: String(row.model_id),
    variant: typeof row.variant === "string" ? row.variant : null,
    input_tokens: input,
    output_tokens: output,
    reasoning_tokens: reasoning,
    cache_read_tokens: cacheRead,
    cache_write_tokens: cacheWrite,
    total_tokens: total,
    cost_usd: finite(row.cost),
    created_at: new Date(createdMs).toISOString(),
    completed_at: completedMs ? new Date(completedMs).toISOString() : null,
  };
}

function integer(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function finite(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function validMs(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 1_000_000_000_000 && value < 10_000_000_000_000;
}

function hashSession(sessionID: string): string {
  if (!sessionID) return "";
  return `h_${crypto.createHash("sha256").update(sessionID).digest("hex").slice(0, 16)}`;
}
