import type {
  ActivityKind,
  ActivityEvent,
  AlertRecord,
  LimitType,
  LimitUnit,
  ProviderConnection,
  QuotaLimit,
  QuotaState,
  Reliability,
  UsageSeriesPoint,
  UsageTotals,
} from "@shared/types";
import { EMPTY_USAGE, formatCompact, formatNumber, formatPercent, formatUsd } from "@shared/quota";

export const TIMEZONE = "America/Sao_Paulo";

export { formatCompact, formatNumber, formatPercent, formatUsd };

export const RELIABILITY_LABEL: Record<Reliability, string> = {
  official: "OFICIAL",
  header: "CABEÇALHO",
  estimated: "ESTIMADO",
  manual: "MANUAL",
  unavailable: "INDISPONÍVEL",
};

export const RELIABILITY_DESCRIPTION: Record<Reliability, string> = {
  official: "Valor retornado por um endpoint oficial do provedor.",
  header: "Valor capturado de cabeçalhos reais de resposta do provedor.",
  estimated: "Estimativa local a partir de uso observado e limites informados pelo usuário. Não é um valor oficial.",
  manual: "Limite ou valor informado manualmente pelo usuário.",
  unavailable: "O provedor não oferece consulta automática de cota ou os dados ainda não foram obtidos.",
};

export const QUOTA_STATE_LABEL: Record<QuotaState, string> = {
  healthy: "Saudável",
  warning: "Atenção",
  critical: "Crítico",
  exhausted: "Esgotado",
  unknown: "Não informado",
};

export const LIMIT_TYPE_LABEL: Record<LimitType, string> = {
  RPM: "RPM",
  RPH: "RPH",
  RPD: "RPD",
  TPM: "TPM",
  TPD: "TPD",
  ITPM: "ITPM",
  OTPM: "OTPM",
  ASH: "ASH",
  ASD: "ASD",
  WEEKLY: "Semanal",
  MONTHLY: "Mensal",
  CREDITS: "Créditos",
  PLAN: "Plano",
  SHARED: "Compartilhada",
  CUSTOM: "Personalizada",
};

export const LIMIT_TYPE_DESCRIPTION: Record<LimitType, string> = {
  RPM: "Requisições por minuto",
  RPH: "Requisições por hora",
  RPD: "Requisições por dia",
  TPM: "Tokens por minuto",
  TPD: "Tokens por dia",
  ITPM: "Tokens de entrada por minuto",
  OTPM: "Tokens de saída por minuto",
  ASH: "Sessões ativas por hora",
  ASD: "Sessões ativas por dia",
  WEEKLY: "Limite semanal",
  MONTHLY: "Limite mensal",
  CREDITS: "Créditos ou orçamento",
  PLAN: "Limite do plano",
  SHARED: "Cota compartilhada entre modelos",
  CUSTOM: "Limite personalizado",
};

export const UNIT_LABEL: Record<LimitUnit, string> = {
  requests: "requisições",
  tokens: "tokens",
  usd: "US$",
  percent: "%",
  count: "unidades",
};

export const CONNECTION_LABEL: Record<ProviderConnection, string> = {
  connected: "Conectado",
  detected: "Detectado",
  observed: "Observado",
  error: "Erro",
  disabled: "Desativado",
};

export const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  usage: "Uso",
  "model.selected": "Modelo",
  session: "Sessão",
  "quota.refresh": "Cota",
  "quota.reset": "Renovação",
  "quota.alert": "Alerta",
  connection: "Conexão",
  error: "Erro",
  plugin: "Plugin",
  credential: "Credencial",
  "limit.change": "Limite",
  sync: "Sincronização",
  provider: "Provedor",
};

export const SOURCE_LABEL: Record<ActivityEvent["source"], string> = {
  "opencode.event": "Evento OpenCode",
  "opencode.db": "Histórico OpenCode",
  "provider.api": "API do provedor",
  plugin: "Plugin opcional",
  system: "Sistema",
};

export function stateColor(state: QuotaState | undefined): string {
  switch (state) {
    case "healthy":
      return "text-success";
    case "warning":
      return "text-warning";
    case "critical":
    case "exhausted":
      return "text-danger";
    default:
      return "text-ink-faint";
  }
}

export function stateDot(state: QuotaState | undefined): string {
  switch (state) {
    case "healthy":
      return "bg-success";
    case "warning":
      return "bg-warning-fill";
    case "critical":
    case "exhausted":
      return "bg-danger";
    default:
      return "bg-ink-faint";
  }
}

export function reliabilityTone(reliability: Reliability): string {
  switch (reliability) {
    case "official":
      return "border-success/45 bg-success/12 text-success";
    case "header":
      return "border-info/45 bg-info/12 text-info";
    case "estimated":
      return "border-warning-fill/70 bg-warning-fill/20 text-warning";
    case "manual":
      return "border-spark/50 bg-spark/14 text-spark-ink";
    default:
      return "border-line bg-panel text-ink-faint";
  }
}

export function connectionTone(connection: ProviderConnection): string {
  switch (connection) {
    case "connected":
      return "text-success";
    case "observed":
      return "text-info";
    case "detected":
      return "text-ink-muted";
    case "error":
      return "text-danger";
    default:
      return "text-ink-faint";
  }
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Não informado";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "Não informado";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(ts));
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "short",
  }).format(new Date(ts));
}

export function formatRelative(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "agora";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "agora";
  const diff = Math.max(0, now - ts);
  if (diff < 20_000) return "agora";
  if (diff < 60_000) return `há ${Math.floor(diff / 1000)} s`;
  if (diff < 3_600_000) return `há ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `há ${Math.floor(diff / 3_600_000)} h`;
  if (diff < 7 * 86_400_000) return `há ${Math.floor(diff / 86_400_000)} d`;
  return formatShortDate(iso);
}

export function formatReset(resetAt: string | undefined, resetSource: QuotaLimit["resetSource"]): string {
  if (!resetAt) {
    if (resetSource === "unknown") return "Horário de reset não informado";
    return "Reset não declarado pela fonte";
  }
  return formatDateTime(resetAt);
}

export function quotaAmount(limit: QuotaLimit): string {
  const used = limit.used;
  const total = limit.total;
  if (used !== undefined && total !== undefined) {
    return `${formatLimitValue(used, limit.unit)} de ${formatLimitValue(total, limit.unit)}`;
  }
  if (limit.remaining !== undefined) return `${formatLimitValue(limit.remaining, limit.unit)} restantes`;
  if (used !== undefined) return `${formatLimitValue(used, limit.unit)} usados`;
  if (total !== undefined) return `Limite de ${formatLimitValue(total, limit.unit)}`;
  return "Valor não informado";
}

export function formatLimitValue(value: number, unit: LimitUnit): string {
  if (unit === "usd") return formatUsd(value);
  if (unit === "percent") return formatPercent(value, 1);
  if (unit === "tokens") return formatCompact(value);
  return formatNumber(value, 2);
}

export function quotaUnavailableLabel(providerName?: string): string {
  return providerName
    ? `${providerName} não oferece cota restante por consulta automática.`
    : "Quota não disponível para consulta automática.";
}

export function alertTone(severity: AlertRecord["severity"]): string {
  if (severity === "error") return "border-clay-fill/50 bg-clay-fill/16 text-danger";
  if (severity === "warning") return "border-warning-fill/70 bg-warning-fill/20 text-warning";
  if (severity === "success") return "border-success/45 bg-success/12 text-success";
  return "border-info/45 bg-info/12 text-info";
}

export function severityText(severity: ActivityEvent["severity"]): string {
  switch (severity) {
    case "success":
      return "text-success";
    case "warning":
      return "text-warning";
    case "error":
      return "text-danger";
    default:
      return "text-info";
  }
}

export function severityDot(severity: ActivityEvent["severity"]): string {
  switch (severity) {
    case "success":
      return "bg-success";
    case "warning":
      return "bg-warning-fill";
    case "error":
      return "bg-danger";
    default:
      return "bg-info";
  }
}

export function planLabel(value: string | undefined): string {
  if (!value) return "";
  return value.replace(/_/g, " ");
}

export function sumSeries(points: UsageSeriesPoint[] | undefined): UsageTotals {
  if (!points?.length) return { ...EMPTY_USAGE };
  return points.reduce<UsageTotals>(
    (totals, point) => ({
      requests: totals.requests + point.requests,
      inputTokens: totals.inputTokens + point.inputTokens,
      outputTokens: totals.outputTokens + point.outputTokens,
      reasoningTokens: totals.reasoningTokens + point.reasoningTokens,
      cacheReadTokens: totals.cacheReadTokens + point.cacheReadTokens,
      cacheWriteTokens: totals.cacheWriteTokens + point.cacheWriteTokens,
      totalTokens: totals.totalTokens + point.totalTokens,
      costUsd: totals.costUsd + point.costUsd,
      lastUsedAt: totals.lastUsedAt,
    }),
    { ...EMPTY_USAGE },
  );
}

export function providerPath(providerID: string): string {
  return `/providers/${encodeURIComponent(providerID)}`;
}

export function modelPath(providerID: string, modelID: string): string {
  return `/models/${encodeURIComponent(providerID)}/${modelID
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;
}

export function emptyUsage(): UsageTotals {
  return { ...EMPTY_USAGE };
}
