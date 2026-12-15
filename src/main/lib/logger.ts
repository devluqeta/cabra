import fs from "node:fs";
import path from "node:path";

const SECRET_PATTERNS: RegExp[] = [
  /(sk-[A-Za-z0-9_-]{8,})/g,
  /(gsk_[A-Za-z0-9_-]{8,})/g,
  /(thk_[A-Za-z0-9_-]{8,})/g,
  /(nvapi-[A-Za-z0-9_-]{8,})/g,
  /(AQ\.[A-Za-z0-9_-]{8,})/g,
  /(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi,
  /(Basic\s+)[A-Za-z0-9+/=]{8,}/gi,
];

export function redactString(input: string): string {
  let out = input;
  for (const pattern of SECRET_PATTERNS) out = out.replace(pattern, (_all, prefix: string) => `${prefix}[REDACTED]`);
  return out;
}

const SECRET_KEY = /(password|passwd|secret|token|api[-_]?key|authorization|cookie|credential|private[-_]?key|refresh|access[-_]?token|cipher)/i;

export function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[depth]";
  if (typeof value === "string") return redactString(value);
  if (typeof value === "number" || typeof value === "boolean" || value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => redactValue(item, depth + 1));
  if (value instanceof Error) return { name: value.name, message: redactString(value.message) };
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SECRET_KEY.test(key) ? "[REDACTED]" : redactValue(item, depth + 1);
    }
    return out;
  }
  return String(value);
}

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogMeta {
  [key: string]: unknown;
}

export class Logger {
  private readonly filePath: string;
  private readonly maxBytes: number;
  private readonly minLevel: LogLevel;
  private readonly levelOrder: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

  constructor(dataDir: string, minLevel: LogLevel = "info", maxBytes = 2_000_000) {
    this.filePath = path.join(dataDir, "opencode-control-center.log");
    this.maxBytes = maxBytes;
    this.minLevel = minLevel;
    fs.mkdirSync(dataDir, { recursive: true });
  }

  debug(message: string, meta?: LogMeta): void {
    this.write("debug", message, meta);
  }

  info(message: string, meta?: LogMeta): void {
    this.write("info", message, meta);
  }

  warn(message: string, meta?: LogMeta): void {
    this.write("warn", message, meta);
  }

  error(message: string, meta?: LogMeta): void {
    this.write("error", message, meta);
  }

  get path(): string {
    return this.filePath;
  }

  private write(level: LogLevel, message: string, meta?: LogMeta): void {
    if (this.levelOrder[level] < this.levelOrder[this.minLevel]) return;
    const safeMessage = redactString(message);
    const safeMeta = meta ? (redactValue(meta) as LogMeta) : undefined;
    const line = JSON.stringify({ at: new Date().toISOString(), level, message: safeMessage, ...(safeMeta ? { meta: safeMeta } : {}) });
    if (level === "error") console.error(`[occ] ${safeMessage}`); else if (level === "warn") console.warn(`[occ] ${safeMessage}`); else console.log(`[occ] ${safeMessage}`);
    try {
      this.rotateIfNeeded();
      fs.appendFileSync(this.filePath, `${line}\n`, "utf8");
    } catch {
      // Logging must never crash the app.
    }
  }

  private rotateIfNeeded(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const stat = fs.statSync(this.filePath);
      if (stat.size < this.maxBytes) return;
      const backup = `${this.filePath}.1`;
      if (fs.existsSync(backup)) fs.rmSync(backup, { force: true });
      fs.renameSync(this.filePath, backup);
    } catch {
      // ignore
    }
  }
}
