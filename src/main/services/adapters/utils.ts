import type { AccountFact, Reliability } from "../../../shared/types";
import { latestIso } from "../../../shared/quota";

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function textValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function numberValue(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

export function booleanValue(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

export function isoValue(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value > 1_000_000_000_000 ? value : value * 1000;
    if (ms > 1_000_000_000_000 && ms < 10_000_000_000_000) return new Date(ms).toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  return undefined;
}

export function fact(input: {
  key: string;
  label: string;
  value: string | number;
  unit?: AccountFact["unit"];
  detail?: string;
  reliability: Reliability;
  source: string;
  observedAt: string;
}): AccountFact {
  return {
    key: input.key,
    label: input.label,
    value: String(input.value),
    unit: input.unit ?? "text",
    detail: input.detail,
    reliability: input.reliability,
    source: input.source,
    observedAt: input.observedAt,
  };
}

export function resolveJsonPath(root: unknown, path: string): unknown {
  if (!path) return undefined;
  const tokens: Array<string | number> = [];
  const pattern = /([^.[\]]+)|\[(\d+)\]/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(path))) {
    if (match[1] !== undefined) tokens.push(match[1]);
    else if (match[2] !== undefined) tokens.push(Number(match[2]));
  }
  let current: unknown = root;
  for (const token of tokens) {
    if (typeof token === "number") {
      if (!Array.isArray(current) || current[token] === undefined) return undefined;
      current = current[token];
    } else {
      if (!current || typeof current !== "object" || Array.isArray(current)) return undefined;
      current = (current as Record<string, unknown>)[token];
    }
    if (current === null) return undefined;
  }
  return current;
}

export function latestOf(...values: Array<string | undefined | null>): string | null {
  return values.reduce<string | null>((acc, value) => latestIso(acc, value ?? null), null);
}
