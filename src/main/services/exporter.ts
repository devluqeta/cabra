import type { HistoryQuery, HistoryRow } from "../../shared/types";
import { getPeriodRange } from "../../shared/quota";
import type { AppDatabase } from "../lib/database";
import type { CatalogService } from "./catalog";
import type { SettingsService } from "./settings";

export interface BuiltExport {
  content: string;
  rows: number;
  filename: string;
  mime: string;
}

export class ExportService {
  constructor(
    private readonly db: AppDatabase,
    private readonly settings: SettingsService,
    private readonly catalog: CatalogService,
  ) {}

  build(query: HistoryQuery): BuiltExport {
    const settings = this.settings.get();
    const range = getPeriodRange(query.period, settings.timezone, new Date(), query.from, query.to);
    const points = this.db.getUsagePoints(range.from.toISOString(), range.to.toISOString(), query.providerID, query.modelID);
    const grouped = new Map<string, HistoryRow>();
    for (const point of points) {
      const at = new Date(point.created_at);
      const key = `${bucketHour(at, settings.timezone)}|${point.provider_id}|${point.model_id}`;
      const row =
        grouped.get(key) ??
        ({
          at: bucketHourIso(at, settings.timezone),
          providerID: point.provider_id,
          providerName: this.catalog.getProviderName(point.provider_id),
          modelID: point.model_id,
          modelName: this.catalog.getModelName(point.provider_id, point.model_id),
          requests: 0,
          inputTokens: 0,
          outputTokens: 0,
          reasoningTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          totalTokens: 0,
          costUsd: 0,
        } satisfies HistoryRow);
      row.requests += 1;
      row.inputTokens += point.input_tokens;
      row.outputTokens += point.output_tokens;
      row.reasoningTokens += point.reasoning_tokens;
      row.cacheReadTokens += point.cache_read_tokens;
      row.cacheWriteTokens += point.cache_write_tokens;
      row.totalTokens += point.total_tokens;
      row.costUsd += point.cost_usd;
      grouped.set(key, row);
    }
    const rows = [...grouped.values()].sort((a, b) => (a.at < b.at ? 1 : -1));
    const stamp = new Date().toISOString().slice(0, 10);
    if (query.format === "json") {
      return {
        content: JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            application: "OpenCode Control Center",
            timezone: settings.timezone,
            range: { from: range.from.toISOString(), to: range.to.toISOString(), label: range.label },
            privacy: "Somente metadados de uso. Nenhum prompt, código ou resposta é armazenado ou exportado.",
            rowCount: rows.length,
            rows,
          },
          null,
          2,
        ),
        rows: rows.length,
        filename: `opencode-control-center-${stamp}.json`,
        mime: "application/json",
      };
    }
    const header = [
      "periodo_local",
      "provedor_id",
      "provedor",
      "modelo_id",
      "modelo",
      "requisicoes",
      "tokens_entrada",
      "tokens_saida",
      "tokens_raciocinio",
      "cache_leitura",
      "cache_escrita",
      "tokens_totais",
      "custo_usd",
    ];
    const lines = [header.join(",")];
    for (const row of rows) {
      lines.push(
        [
          row.at,
          row.providerID,
          row.providerName,
          row.modelID,
          row.modelName,
          row.requests,
          row.inputTokens,
          row.outputTokens,
          row.reasoningTokens,
          row.cacheReadTokens,
          row.cacheWriteTokens,
          row.totalTokens,
          row.costUsd.toFixed(8),
        ]
          .map(csvCell)
          .join(","),
      );
    }
    return {
      content: `\uFEFF${lines.join("\r\n")}\r\n`,
      rows: rows.length,
      filename: `opencode-control-center-${stamp}.csv`,
      mime: "text/csv;charset=utf-8",
    };
  }
}

function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function bucketHour(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function bucketHourIso(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:00:00`;
}
