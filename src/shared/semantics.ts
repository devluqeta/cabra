import type {
  AgentState,
  AlertKind,
  AlertRecord,
  ConnectionStatus,
  ProviderConnection,
  QuotaState,
  Reliability,
} from "./types";

/**
 * Single source of truth for semantic colors.
 *
 * Brand red (`accent`) is never used to mean "healthy". Health states are
 * derived exclusively from observed data:
 *   success  -> connected / healthy / success
 *   warning  -> connecting / reconnecting / attention
 *   danger   -> disconnected / error / critical
 *   neutral  -> paused / disabled / unknown
 */
export type SemanticTone = "success" | "warning" | "danger" | "neutral" | "info" | "accent";

export type ConnectionViewKey =
  | "connected"
  | "connecting"
  | "disconnected"
  | "error"
  | "paused"
  | "unknown";

export interface ConnectionView {
  key: ConnectionViewKey;
  label: string;
  detail: string;
  tone: SemanticTone;
  pulse: boolean;
}

export function connectionView(
  connection: Pick<ConnectionStatus, "state" | "lastError"> | null | undefined,
  paused = false,
): ConnectionView {
  if (paused) {
    return {
      key: "paused",
      label: "Monitoramento pausado",
      detail: "A coleta está suspensa; o histórico observado continua disponível.",
      tone: "neutral",
      pulse: false,
    };
  }
  if (!connection) {
    return {
      key: "unknown",
      label: "Verificando conexão",
      detail: "Aguardando a primeira leitura real do OpenCode.",
      tone: "neutral",
      pulse: false,
    };
  }
  switch (connection.state) {
    case "connected":
      return {
        key: "connected",
        label: "OpenCode conectado",
        detail: "API local respondendo com dados observados.",
        tone: "success",
        pulse: true,
      };
    case "connecting":
      return {
        key: "connecting",
        label: "Conectando ao OpenCode",
        detail: "Descoberta local em andamento.",
        tone: "warning",
        pulse: true,
      };
    case "error":
      return {
        key: "error",
        label: "Falha na conexão",
        detail: connection.lastError ?? "A API local respondeu com erro.",
        tone: "danger",
        pulse: false,
      };
    default:
      return {
        key: "disconnected",
        label: "OpenCode desconectado",
        detail: connection.lastError ?? "Nenhuma instância local respondeu.",
        tone: "danger",
        pulse: false,
      };
  }
}

export interface EventStreamView {
  key: ConnectionStatus["eventStream"] | "unknown";
  label: string;
  detail: string;
  tone: SemanticTone;
}

export function eventStreamView(stream: ConnectionStatus["eventStream"] | null | undefined): EventStreamView {
  switch (stream) {
    case "connected":
      return { key: "connected", label: "SSE ao vivo", detail: "Canal de eventos em tempo real conectado.", tone: "success" };
    case "reconnecting":
      return { key: "reconnecting", label: "SSE reconectando", detail: "O canal caiu e está tentando reconectar.", tone: "warning" };
    case "disconnected":
      return { key: "disconnected", label: "SSE desconectado", detail: "O canal de eventos em tempo real está indisponível.", tone: "danger" };
    case "disabled":
      return { key: "disabled", label: "SSE desativado", detail: "A captura de eventos está desativada nas preferências.", tone: "neutral" };
    default:
      return { key: "unknown", label: "SSE aguardando", detail: "Nenhum estado de eventos observado ainda.", tone: "neutral" };
  }
}

export const PROVIDER_CONNECTION_META: Record<ProviderConnection, { label: string; tone: SemanticTone }> = {
  connected: { label: "Conectado", tone: "success" },
  observed: { label: "Observado", tone: "info" },
  detected: { label: "Detectado", tone: "neutral" },
  error: { label: "Erro", tone: "danger" },
  disabled: { label: "Desativado", tone: "neutral" },
};

export function providerConnectionTone(connection: ProviderConnection): SemanticTone {
  return PROVIDER_CONNECTION_META[connection].tone;
}

export const QUOTA_STATE_META: Record<QuotaState, { label: string; tone: SemanticTone }> = {
  healthy: { label: "Saudável", tone: "success" },
  warning: { label: "Atenção", tone: "warning" },
  critical: { label: "Crítico", tone: "danger" },
  exhausted: { label: "Esgotado", tone: "danger" },
  unknown: { label: "Desconhecido", tone: "neutral" },
};

export function quotaStateTone(state: QuotaState): SemanticTone {
  return QUOTA_STATE_META[state].tone;
}

export const RELIABILITY_TONE: Record<Reliability, SemanticTone> = {
  official: "success",
  header: "info",
  estimated: "warning",
  manual: "neutral",
  unavailable: "neutral",
};

export const AGENT_STATE_META: Record<AgentState, { label: string; tone: SemanticTone }> = {
  idle: { label: "Ocioso", tone: "neutral" },
  working: { label: "Trabalhando", tone: "success" },
  analyzing: { label: "Analisando", tone: "success" },
  tools: { label: "Executando ferramentas", tone: "success" },
  waiting: { label: "Aguardando", tone: "warning" },
  done: { label: "Concluído", tone: "info" },
  failed: { label: "Falhou", tone: "danger" },
  interrupted: { label: "Interrompido", tone: "warning" },
};

// ---------------------------------------------------------------------------
// Notifications / alerts
// ---------------------------------------------------------------------------

export type AlertCategory = AlertRecord["severity"];

export const ALERT_CATEGORY_META: Record<AlertCategory, { label: string; tone: SemanticTone }> = {
  success: { label: "Sucesso", tone: "success" },
  info: { label: "Informação", tone: "info" },
  warning: { label: "Atenção", tone: "warning" },
  error: { label: "Erro", tone: "danger" },
};

export function alertCategory(severity: AlertCategory): AlertCategory {
  return severity;
}

export type AlertSource = "quota" | "provider" | "credential" | "sync" | "plugin" | "system";

export const ALERT_SOURCE_META: Record<AlertSource, { label: string; tone: SemanticTone }> = {
  quota: { label: "Cotas", tone: "warning" },
  provider: { label: "Provedores", tone: "info" },
  credential: { label: "Credenciais", tone: "danger" },
  sync: { label: "Sincronização", tone: "danger" },
  plugin: { label: "Plugin", tone: "info" },
  system: { label: "Sistema", tone: "neutral" },
};

export function alertSource(kind: AlertKind): AlertSource {
  switch (kind) {
    case "quota.threshold":
    case "quota.exhausted":
    case "quota.reset":
    case "limit.changed":
      return "quota";
    case "provider.disconnected":
    case "provider.reconnected":
    case "model.unavailable":
      return "provider";
    case "credential.invalid":
      return "credential";
    case "sync.failed":
      return "sync";
    case "plugin.needed":
      return "plugin";
    default:
      return "system";
  }
}

/**
 * Navigation target for an alert. Returns null for alerts that have no
 * dedicated screen, so the UI never links to a made-up route.
 */
export function alertSourcePath(
  alert: Pick<AlertRecord, "kind" | "providerID" | "modelID">,
): string | null {
  const providerID = alert.providerID ? encodeURIComponent(alert.providerID) : null;
  switch (alertSource(alert.kind)) {
    case "quota":
      return providerID ? `/providers/${providerID}#quotas` : "/quotas";
    case "provider":
      if (alert.kind === "model.unavailable" && providerID && alert.modelID) {
        return `/models/${providerID}/${encodeURIComponent(alert.modelID)}`;
      }
      return providerID ? `/providers/${providerID}` : "/providers";
    case "credential":
      return "/settings#credenciais";
    case "sync":
      return "/diagnostics";
    case "plugin":
      return "/settings";
    default:
      return null;
  }
}
