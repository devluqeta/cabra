import type {
  LimitType,
  LimitUnit,
  Period,
  QuotaLimit,
  QuotaState,
  Reliability,
  UsageTotals,
} from "./types";

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

export const DEFAULT_THRESHOLDS = [50, 70, 80, 90, 95, 100];

export const EMPTY_USAGE: UsageTotals = {
  requests: 0,
  inputTokens: 0,
  outputTokens: 0,
  reasoningTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  totalTokens: 0,
  costUsd: 0,
  lastUsedAt: null,
};

export function addUsage(a: UsageTotals, b: UsageTotals): UsageTotals {
  return {
    requests: a.requests + b.requests,
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    reasoningTokens: a.reasoningTokens + b.reasoningTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
    totalTokens: a.totalTokens + b.totalTokens,
    costUsd: a.costUsd + b.costUsd,
    lastUsedAt: latestIso(a.lastUsedAt, b.lastUsedAt),
  };
}

export function latestIso(a: string | null | undefined, b: string | null | undefined): string | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

export function finiteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

export function nonNegative(value: unknown): number | undefined {
  const n = finiteNumber(value);
  return n === undefined ? undefined : Math.max(0, n);
}

/**
 * percentual_utilizado = (utilizado / limite) * 100
 * Returns undefined when either side is missing or the limit is <= 0.
 * Never fabricates a percentage.
 */
export function computePercent(used: number | undefined | null, total: number | undefined | null): number | undefined {
  if (used === undefined || used === null || total === undefined || total === null) return undefined;
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return undefined;
  return (Math.max(0, used) / total) * 100;
}

export function computeRemaining(
  total: number | undefined | null,
  used: number | undefined | null,
  remaining: number | undefined | null,
): number | undefined {
  if (remaining !== undefined && remaining !== null && Number.isFinite(remaining)) return Math.max(0, remaining);
  if (total === undefined || used === undefined || total === null || used === null) return undefined;
  if (!Number.isFinite(total) || !Number.isFinite(used)) return undefined;
  return Math.max(0, total - Math.max(0, used));
}

export function quotaState(
  percentUsed: number | undefined,
  exhausted?: boolean | null,
  warningAt = 70,
  criticalAt = 90,
): QuotaState {
  if (exhausted === true) return "exhausted";
  if (percentUsed === undefined || !Number.isFinite(percentUsed)) return "unknown";
  if (percentUsed >= 100) return "exhausted";
  if (percentUsed >= criticalAt) return "critical";
  if (percentUsed >= warningAt) return "warning";
  return "healthy";
}

export interface QuotaDraft {
  key: string;
  providerID: string;
  providerName: string;
  modelID?: string;
  modelName?: string;
  label: string;
  description?: string;
  type: LimitType;
  unit: LimitUnit;
  scope: QuotaLimit["scope"];
  total?: number;
  used?: number;
  remaining?: number;
  periodStart?: string;
  periodEnd?: string;
  resetAt?: string;
  resetSource?: QuotaLimit["resetSource"];
  reliability: Reliability;
  observedAt: string;
  source: string;
  shared?: boolean;
  exhausted?: boolean | null;
  notes?: string;
  accountLabel?: string;
  raw?: Record<string, string | number | boolean | null>;
}

export function makeQuotaLimit(draft: QuotaDraft, warningAt = 70, criticalAt = 90): QuotaLimit {
  const total = sanitizeLimitValue(draft.total);
  const used = sanitizeLimitValue(draft.used);
  const percentUsed = computePercent(used, total);
  const remaining = computeRemaining(total, used, draft.remaining);
  const percentRemaining = percentUsed === undefined ? undefined : 100 - percentUsed;
  return {
    ...draft,
    total,
    used,
    remaining,
    percentUsed,
    percentRemaining,
    resetSource: draft.resetSource ?? (draft.resetAt ? "api" : "unknown"),
    shared: draft.shared ?? (draft.scope === "shared" || draft.scope === "provider"),
    reliability: draft.reliability,
    state: quotaState(percentUsed, draft.exhausted, warningAt, criticalAt),
    exhausted: draft.exhausted ?? (percentUsed !== undefined ? percentUsed >= 100 : undefined),
  };
}

function sanitizeLimitValue(value: number | undefined): number | undefined {
  if (value === undefined || value === null || !Number.isFinite(value)) return undefined;
  return Math.max(0, value);
}

export function highestCrossedThreshold(percent: number | undefined, thresholds: number[]): number | null {
  if (percent === undefined || !Number.isFinite(percent)) return null;
  const sorted = [...thresholds].filter((t) => Number.isFinite(t) && t > 0).sort((a, b) => a - b);
  let crossed: number | null = null;
  for (const threshold of sorted) if (percent >= threshold) crossed = threshold;
  return crossed;
}

export function isQuotaStale(observedAt: string | undefined, now: Date, staleAfterMs: number): boolean {
  if (!observedAt) return true;
  const ts = Date.parse(observedAt);
  if (!Number.isFinite(ts)) return true;
  return now.getTime() - ts > staleAfterMs;
}

/** Parses Go-style durations used by Groq: 2m59.56s, 7.66s, 1h2m3s, 500ms. */
export function parseGoDuration(input: string | undefined | null): number | undefined {
  if (!input) return undefined;
  const value = input.trim().toLowerCase();
  if (!value) return undefined;
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value) * 1000;
  const re = /(\d+(?:\.\d+)?)(ms|s|m|h|d|us|µs|ns)/g;
  let match: RegExpExecArray | null;
  let total = 0;
  let matched = false;
  while ((match = re.exec(value))) {
    matched = true;
    const amount = Number(match[1]);
    const unit = match[2];
    const factor =
      unit === "ns" ? 1e-6 : unit === "us" || unit === "µs" ? 1e-3 : unit === "ms" ? 1 : unit === "s" ? 1000 : unit === "m" ? MINUTE : unit === "h" ? HOUR : DAY;
    total += amount * factor;
  }
  return matched ? total : undefined;
}

export function parseRetryAfter(input: string | undefined | null, now = new Date()): number | undefined {
  if (!input) return undefined;
  const trimmed = input.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.max(0, Number(trimmed) * 1000);
  const ts = Date.parse(trimmed);
  if (Number.isFinite(ts)) return Math.max(0, ts - now.getTime());
  return parseGoDuration(trimmed);
}

export function parseInstant(input: string | number | undefined | null): string | undefined {
  if (input === undefined || input === null) return undefined;
  const ts = typeof input === "number" ? input : Date.parse(input);
  if (!Number.isFinite(ts)) return undefined;
  return new Date(ts).toISOString();
}

export function addMs(date: Date, ms: number): Date {
  return new Date(date.getTime() + ms);
}

export function addSeconds(date: Date, seconds: number): Date {
  return addMs(date, seconds * 1000);
}

export function formatNumber(value: number | undefined | null, maximumFractionDigits = 0): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits }).format(value);
}

export function formatPercent(value: number | undefined | null, digits = 0): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value)}%`;
}

export function formatUsd(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD", maximumFractionDigits: 4 }).format(value);
}

export function formatCompact(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

// ---------------------------------------------------------------------------
// Timezone helpers (IANA). No external dependency; DST-safe via offset probing.
// ---------------------------------------------------------------------------

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    partsFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = partsFormatter(timeZone).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

function offsetAt(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUTC - Math.floor(date.getTime() / 1000) * 1000;
}

export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  timeZone = "UTC",
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  const offset1 = offsetAt(new Date(guess), timeZone);
  let candidate = guess - offset1;
  const offset2 = offsetAt(new Date(candidate), timeZone);
  if (offset2 !== offset1) candidate = guess - offset2;
  return new Date(candidate);
}

export function zonedStartOfDay(date: Date, timeZone: string): Date {
  const p = zonedParts(date, timeZone);
  return zonedTimeToUtc(p.year, p.month, p.day, 0, 0, 0, timeZone);
}

export function zonedEndOfDay(date: Date, timeZone: string): Date {
  const start = zonedStartOfDay(date, timeZone);
  return new Date(nextZonedDay(start, timeZone).getTime() - 1);
}

export function zonedStartOfHour(date: Date, timeZone: string): Date {
  const p = zonedParts(date, timeZone);
  return zonedTimeToUtc(p.year, p.month, p.day, p.hour, 0, 0, timeZone);
}

export function zonedStartOfMonth(date: Date, timeZone: string): Date {
  const p = zonedParts(date, timeZone);
  return zonedTimeToUtc(p.year, p.month, 1, 0, 0, 0, timeZone);
}

export function zonedStartOfWeek(date: Date, timeZone: string, weekStartsOn = 1): Date {
  const p = zonedParts(date, timeZone);
  const local = new Date(Date.UTC(p.year, p.month - 1, p.day));
  const localDay = local.getUTCDay();
  const delta = (localDay - weekStartsOn + 7) % 7;
  local.setUTCDate(local.getUTCDate() - delta);
  return zonedTimeToUtc(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate(), 0, 0, 0, timeZone);
}

export function addZonedDays(date: Date, days: number, timeZone: string): Date {
  const p = zonedParts(date, timeZone);
  const local = new Date(Date.UTC(p.year, p.month - 1, p.day + days, p.hour, p.minute, p.second));
  return zonedTimeToUtc(
    local.getUTCFullYear(),
    local.getUTCMonth() + 1,
    local.getUTCDate(),
    local.getUTCHours(),
    local.getUTCMinutes(),
    local.getUTCSeconds(),
    timeZone,
  );
}

export function nextZonedDay(date: Date, timeZone: string): Date {
  return addZonedDays(zonedStartOfDay(date, timeZone), 1, timeZone);
}

export function nextZonedHour(date: Date, timeZone: string): Date {
  const p = zonedParts(date, timeZone);
  const local = new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour + 1));
  return zonedTimeToUtc(
    local.getUTCFullYear(),
    local.getUTCMonth() + 1,
    local.getUTCDate(),
    local.getUTCHours(),
    0,
    0,
    timeZone,
  );
}

export function nextQuotaReset(
  rule: "minute" | "hour" | "day" | "week" | "month" | "rolling",
  timeZone: string,
  now = new Date(),
): Date {
  switch (rule) {
    case "minute":
      return new Date(Math.floor(now.getTime() / MINUTE) * MINUTE + MINUTE);
    case "hour":
      return new Date(Math.floor(now.getTime() / HOUR) * HOUR + HOUR);
    case "day":
      return nextZonedDay(now, timeZone);
    case "week": {
      const start = zonedStartOfWeek(now, timeZone);
      return addZonedDays(start, 7, timeZone);
    }
    case "month": {
      const p = zonedParts(now, timeZone);
      const next = new Date(Date.UTC(p.year, p.month, 1));
      return zonedTimeToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, 1, 0, 0, 0, timeZone);
    }
    case "rolling":
      return new Date(now.getTime() + MINUTE);
  }
}

export interface PeriodRange {
  from: Date;
  to: Date;
  label: string;
  granularity: "hour" | "day";
  period: Period;
}

export function getPeriodRange(
  period: Period,
  timeZone: string,
  now = new Date(),
  customFrom?: string,
  customTo?: string,
): PeriodRange {
  switch (period) {
    case "today":
      return {
        from: zonedStartOfDay(now, timeZone),
        to: now,
        label: "Hoje",
        granularity: "hour",
        period,
      };
    case "24h":
      return {
        from: new Date(now.getTime() - DAY),
        to: now,
        label: "Últimas 24 horas",
        granularity: "hour",
        period,
      };
    case "7d":
      return {
        from: zonedStartOfDay(addZonedDays(now, -6, timeZone), timeZone),
        to: now,
        label: "Últimos 7 dias",
        granularity: "day",
        period,
      };
    case "30d":
      return {
        from: zonedStartOfDay(addZonedDays(now, -29, timeZone), timeZone),
        to: now,
        label: "Últimos 30 dias",
        granularity: "day",
        period,
      };
    case "month":
      return {
        from: zonedStartOfMonth(now, timeZone),
        to: now,
        label: new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone }).format(now),
        granularity: "day",
        period,
      };
    case "custom": {
      const from = customFrom ? new Date(customFrom) : zonedStartOfDay(addZonedDays(now, -6, timeZone), timeZone);
      const to = customTo ? new Date(customTo) : now;
      const span = to.getTime() - from.getTime();
      return {
        from,
        to: to.getTime() > from.getTime() ? to : new Date(from.getTime() + DAY),
        label: "Período personalizado",
        granularity: span > 2 * DAY ? "day" : "hour",
        period,
      };
    }
  }
}

export function enumerateBuckets(
  from: Date,
  to: Date,
  granularity: "hour" | "day",
  timeZone: string,
): Array<{ key: string; label: string; start: Date; end: Date }> {
  const buckets: Array<{ key: string; label: string; start: Date; end: Date }> = [];
  const step = granularity === "day" ? 1 : 0;
  let cursor = granularity === "day" ? zonedStartOfDay(from, timeZone) : zonedStartOfHour(from, timeZone);
  let guard = 0;
  while (cursor.getTime() <= to.getTime() && guard < 1000) {
    const next =
      granularity === "day"
        ? addZonedDays(cursor, step, timeZone)
        : nextZonedHour(cursor, timeZone);
    const key = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      ...(granularity === "hour" ? { hour: "2-digit", hourCycle: "h23" as const } : {}),
    }).format(cursor);
    const label =
      granularity === "day"
        ? new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone }).format(cursor)
        : new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone }).format(cursor);
    buckets.push({ key, label, start: cursor, end: next });
    cursor = next;
    guard++;
  }
  return buckets;
}

export function bucketUsage(
  items: Array<{ at: number; usage: UsageTotals }>,
  buckets: Array<{ key: string; label: string; start: Date; end: Date }>,
): Array<{
  key: string;
  label: string;
  start: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  costUsd: number;
}> {
  const result = buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    start: bucket.start.toISOString(),
    requests: 0,
    inputTokens: 0,
    outputTokens: 0,
    reasoningTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    totalTokens: 0,
    costUsd: 0,
  }));
  for (const item of items) {
    // Buckets are chronological; use a reverse scan biased to the most recent bucket.
    for (let i = result.length - 1; i >= 0; i--) {
      if (item.at >= buckets[i].start.getTime() && item.at < buckets[i].end.getTime()) {
        const point = result[i];
        point.requests += item.usage.requests;
        point.inputTokens += item.usage.inputTokens;
        point.outputTokens += item.usage.outputTokens;
        point.reasoningTokens += item.usage.reasoningTokens;
        point.cacheReadTokens += item.usage.cacheReadTokens;
        point.cacheWriteTokens += item.usage.cacheWriteTokens;
        point.totalTokens += item.usage.totalTokens;
        point.costUsd += item.usage.costUsd;
        break;
      }
    }
  }
  return result;
}

export function countdownParts(target: string | undefined, now = new Date()): { days: number; hours: number; minutes: number; seconds: number; past: boolean } | null {
  if (!target) return null;
  const ts = Date.parse(target);
  if (!Number.isFinite(ts)) return null;
  let diff = Math.max(0, ts - now.getTime());
  const past = ts <= now.getTime();
  const days = Math.floor(diff / DAY);
  diff -= days * DAY;
  const hours = Math.floor(diff / HOUR);
  diff -= hours * HOUR;
  const minutes = Math.floor(diff / MINUTE);
  diff -= minutes * MINUTE;
  const seconds = Math.floor(diff / 1000);
  return { days, hours, minutes, seconds, past };
}

export function formatCountdown(target: string | undefined, now = new Date()): string {
  const parts = countdownParts(target, now);
  if (!parts) return "Não informado";
  if (parts.past) return "Renovando…";
  if (parts.days > 0) return `${parts.days}d ${parts.hours}h`;
  if (parts.hours > 0) return `${parts.hours}h ${parts.minutes}m`;
  if (parts.minutes > 0) return `${parts.minutes}m ${parts.seconds}s`;
  return `${parts.seconds}s`;
}

export function daysInMonth(year: number, month: number, timeZone: string): number {
  const next = month === 12 ? zonedTimeToUtc(year + 1, 1, 1, 0, 0, 0, timeZone) : zonedTimeToUtc(year, month + 1, 1, 0, 0, 0, timeZone);
  const start = zonedTimeToUtc(year, month, 1, 0, 0, 0, timeZone);
  return Math.round((next.getTime() - start.getTime()) / DAY);
}
