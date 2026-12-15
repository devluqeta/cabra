import type { AppSettings, ManualLimit, QuotaLimit, UsageTotals } from "../../shared/types";
import type { AppDatabase, UsageRow } from "../lib/database";
import {
  addZonedDays,
  makeQuotaLimit,
  nextZonedDay,
  nextZonedHour,
  zonedStartOfDay,
  zonedStartOfHour,
  zonedStartOfMonth,
  zonedStartOfWeek,
  zonedTimeToUtc,
  zonedParts,
} from "../../shared/quota";

export interface ManualLimitWindow {
  from: Date;
  to: Date;
  resetAt: Date;
}

export function manualLimitWindow(limit: ManualLimit, now: Date): ManualLimitWindow {
  const zone = limit.timezone || "America/Sao_Paulo";
  switch (limit.period) {
    case "minute": {
      const start = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
      return { from: start, to: now, resetAt: new Date(start.getTime() + 60_000) };
    }
    case "hour": {
      const start = zonedStartOfHour(now, zone);
      return { from: start, to: now, resetAt: nextZonedHour(start, zone) };
    }
    case "day": {
      const start = zonedStartOfDay(now, zone);
      return { from: start, to: now, resetAt: nextZonedDay(start, zone) };
    }
    case "week": {
      const start = zonedStartOfWeek(now, zone);
      return { from: start, to: now, resetAt: addZonedDays(start, 7, zone) };
    }
    case "month": {
      const start = zonedStartOfMonth(now, zone);
      const parts = zonedParts(start, zone);
      const nextMonth = zonedTimeToUtc(parts.year, parts.month === 12 ? 13 : parts.month + 1, 1, 0, 0, 0, zone);
      return { from: start, to: now, resetAt: nextMonth };
    }
  }
}

export function evaluateManualLimits(
  db: AppDatabase,
  settings: AppSettings,
  providerID: string,
  now = new Date(),
): QuotaLimit[] {
  const limits = settings.manualLimits.filter((limit) => limit.providerID === providerID);
  if (!limits.length) return [];
  return limits.map((limit) => {
    const window = manualLimitWindow(limit, now);
    const rows = db.getUsageRows(window.from.toISOString(), window.to.toISOString(), providerID, limit.modelID);
    const usage = aggregate(rows);
    const used = usageForUnit(limit, usage);
    const isGoogle = providerID === "google";
    const notes = isGoogle
      ? "ESTIMATIVA LOCAL: limite configurado manualmente pelo usuário; uso calculado somente a partir de eventos observados no OpenCode. Chamadas feitas fora do OpenCode não entram nesta estimativa."
      : "Limite configurado manualmente. O uso exibido é calculado a partir dos eventos observados no OpenCode.";
    return makeQuotaLimit({
      key: `manual:${limit.id}`,
      providerID,
      providerName: limit.providerName || providerID,
      modelID: limit.modelID,
      label: isGoogle ? `Estimativa local — ${labelFor(limit)}` : labelFor(limit),
      description: `Limite manual de ${limit.total} ${unitLabel(limit)} por ${periodLabel(limit.period)}; uso observado localmente.`,
      type: limit.type,
      unit: limit.unit,
      scope: limit.modelID ? "model" : "provider",
      total: limit.total,
      used,
      periodStart: window.from.toISOString(),
      resetAt: window.resetAt.toISOString(),
      resetSource: "manual",
      reliability: isGoogle ? "estimated" : "manual",
      observedAt: now.toISOString(),
      source: "Limite manual + eventos do OpenCode",
      shared: !limit.modelID,
      notes: limit.resetAt ? `${notes} Reset personalizado informado: ${limit.resetAt}.` : notes,
    });
  });
}

function usageForUnit(limit: ManualLimit, usage: UsageTotals): number | undefined {
  switch (limit.unit) {
    case "requests":
      return usage.requests;
    case "tokens":
      if (limit.type === "ITPM") return usage.inputTokens;
      if (limit.type === "OTPM") return usage.outputTokens + usage.reasoningTokens;
      return usage.totalTokens;
    case "usd":
      return usage.costUsd;
    case "count":
      return usage.requests;
    case "percent":
      return undefined;
  }
}

function aggregate(rows: UsageRow[]): UsageTotals {
  const usage: UsageTotals = {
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
  for (const row of rows) {
    usage.requests += 1;
    usage.inputTokens += row.input_tokens;
    usage.outputTokens += row.output_tokens;
    usage.reasoningTokens += row.reasoning_tokens;
    usage.cacheReadTokens += row.cache_read_tokens;
    usage.cacheWriteTokens += row.cache_write_tokens;
    usage.totalTokens += row.total_tokens;
    usage.costUsd += row.cost_usd;
    if (!usage.lastUsedAt || row.created_at > usage.lastUsedAt) usage.lastUsedAt = row.created_at;
  }
  return usage;
}

function labelFor(limit: ManualLimit): string {
  if (limit.type === "CUSTOM") return limit.notes?.slice(0, 80) || "Limite personalizado";
  return `${limit.type} — limite manual`;
}

function unitLabel(limit: ManualLimit): string {
  switch (limit.unit) {
    case "requests":
      return "requisições";
    case "tokens":
      return "tokens";
    case "usd":
      return "USD";
    case "count":
      return "unidades";
    case "percent":
      return "%";
  }
}

function periodLabel(period: ManualLimit["period"]): string {
  switch (period) {
    case "minute":
      return "minuto";
    case "hour":
      return "hora";
    case "day":
      return "dia";
    case "week":
      return "semana";
    case "month":
      return "mês";
  }
}
