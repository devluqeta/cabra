import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, BellRing, CheckCheck, Settings2, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/common/page-header";
import { EmptyStrip, ErrorNotice } from "@/components/common/feedback";
import { StatCard } from "@/components/common/stat-card";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { AlertList } from "@/components/alerts/alert-list";
import { useAlerts, useSettings } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { formatDateTime, formatNumber } from "@/lib/format";
import { badgeVariantForTone } from "@/lib/tone";
import { cn, errorMessage } from "@/lib/utils";
import {
  ALERT_CATEGORY_META,
  ALERT_SOURCE_META,
  alertCategory,
  alertSource,
  type AlertSource,
} from "@shared/semantics";
import type { AlertRecord } from "@shared/types";

type Filter = "all" | "unread" | AlertRecord["severity"];

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "unread", label: "Não lidos" },
  { key: "success", label: "Sucesso" },
  { key: "info", label: "Informação" },
  { key: "warning", label: "Atenção" },
  { key: "error", label: "Erro" },
];

const SOURCES: Array<{ key: AlertSource | "all"; label: string }> = [
  { key: "all", label: "Todas as fontes" },
  { key: "quota", label: "Cotas" },
  { key: "provider", label: "Provedores" },
  { key: "credential", label: "Credenciais" },
  { key: "sync", label: "Sincronização" },
  { key: "plugin", label: "Plugin" },
  { key: "system", label: "Sistema" },
];

export function AlertsPage() {
  const { data, isLoading, isError, error, refetch } = useAlerts();
  const { data: settings } = useSettings();
  const { run, pendingKey } = useAsyncAction();
  const [filter, setFilter] = useState<Filter>("all");
  const [source, setSource] = useState<AlertSource | "all">("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const alerts = data ?? [];
  const unread = alerts.filter((alert) => !alert.read && !alert.dismissed);
  const filtered = useMemo(
    () =>
      alerts.filter((alert) => {
        if (filter === "unread" && (alert.read || alert.dismissed)) return false;
        if (filter !== "all" && filter !== "unread" && alert.severity !== filter) return false;
        if (source !== "all" && alertSource(alert.kind) !== source) return false;
        return true;
      }),
    [alerts, filter, source],
  );

  const counts = useMemo(
    () => ({
      success: alerts.filter((alert) => alert.severity === "success").length,
      info: alerts.filter((alert) => alert.severity === "info").length,
      warning: alerts.filter((alert) => alert.severity === "warning").length,
      error: alerts.filter((alert) => alert.severity === "error").length,
    }),
    [alerts],
  );

  const alertSettings = settings?.alerts;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Central de notificações"
        title="Alertas"
        subtitle="Histórico persistente por categoria — sucesso, informação, atenção e erro. Cada alerta nasce de dados reais, tem uma chave de ocorrência e leva à tela de origem. Reconexões não geram spam."
        actions={
          <>
            {unread.length ? (
              <Button variant="secondary" onClick={() => void run("mark-all", () => api.markAlertsRead())} loading={pendingKey === "mark-all"}>
                <CheckCheck className="h-3.5 w-3.5" />
                Marcar todos como lidos
              </Button>
            ) : null}
            <Button asChild variant="ghost">
              <Link to="/settings#alertas">
                <Settings2 className="h-3.5 w-3.5" />
                Configurar
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Não lidos" value={formatNumber(unread.length)} tone={unread.length ? "warning" : "neutral"} icon={BellRing} />
        <StatCard label="Sucesso" value={formatNumber(counts.success)} tone="success" icon={Bell} />
        <StatCard label="Atenção" value={formatNumber(counts.warning)} tone={counts.warning ? "warning" : "neutral"} icon={ShieldAlert} />
        <StatCard label="Erros" value={formatNumber(counts.error)} tone={counts.error ? "danger" : "neutral"} icon={BellRing} />
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader className="flex-wrap gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTERS.map((item) => {
                const count =
                  item.key === "unread"
                    ? unread.length
                    : item.key === "all"
                      ? alerts.length
                      : counts[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors",
                      filter === item.key
                        ? "border-accent/30 bg-accent/12 text-accent"
                        : "border-transparent text-ink-muted hover:bg-panel hover:text-ink-soft",
                    )}
                  >
                    {item.label}
                    {count ? <span className="text-[9px] tabular text-ink-faint">{count}</span> : null}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={source}
                onChange={(event) => setSource(event.target.value as AlertSource | "all")}
                aria-label="Filtrar por fonte"
                className="h-8 w-[150px] text-[11px]"
              >
                {SOURCES.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </Select>
              <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)} disabled={!alerts.length}>
                <Trash2 className="h-3.5 w-3.5 text-danger" />
                Limpar
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-1">
            {isError && !data ? (
              <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
            ) : isLoading && !data ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div key={index} className="rounded-xl border border-line p-3">
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="mt-2 h-2 w-4/5" />
                  </div>
                ))}
              </div>
            ) : (
              <AlertList
                alerts={filtered}
                markingId={pendingKey}
                onMarkRead={(id) => void run(`read:${id}`, () => api.markAlertsRead([id]))}
              />
            )}
          </CardContent>
        </Card>

        <div className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle>Limiares monitorados</CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              <div className="flex flex-wrap gap-1.5">
                {(alertSettings?.thresholds ?? [50, 70, 80, 90, 95, 100]).map((threshold) => (
                  <span
                    key={threshold}
                    className={cn(
                      "rounded-md border px-2 py-1 text-[10px] font-semibold tabular",
                      threshold >= 90 ? "border-danger/25 bg-danger/8 text-danger" : threshold >= 70 ? "border-warning/25 bg-warning/8 text-warning" : "border-line bg-panel text-ink-muted",
                    )}
                  >
                    {threshold}%
                  </span>
                ))}
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-ink-faint">
                Os limiares são aplicados por medidor independente. Um alerta de 50% nunca é substituído por um cálculo agregado entre provedores.
              </p>
              <div className="mt-3 space-y-1.5 border-t border-line/70 pt-3 text-[10px]">
                <SettingRow label="Alertas ativos" value={alertSettings?.enabled ? "sim" : "não"} good={alertSettings?.enabled} />
                <SettingRow label="Notificações do Windows" value={alertSettings?.native ? "ativas" : "desativadas"} good={alertSettings?.native} />
                <SettingRow label="Desconexão de provedor" value={alertSettings?.providerDisconnect ? "sim" : "não"} good={alertSettings?.providerDisconnect} />
                <SettingRow label="Falha de sincronização" value={alertSettings?.syncFailure ? "sim" : "não"} good={alertSettings?.syncFailure} />
                <SettingRow label="Reset de cota" value={alertSettings?.quotaReset ? "sim" : "não"} good={alertSettings?.quotaReset} />
                <SettingRow label="Mudança de limite" value={alertSettings?.limitChange ? "sim" : "não"} good={alertSettings?.limitChange} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Último alerta</CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              {alerts[0] ? (
                <div className="text-[11px]">
                  <div className="flex items-center gap-2">
                    <Badge variant={badgeVariantForTone(ALERT_CATEGORY_META[alertCategory(alerts[0].severity)].tone)} className="px-1.5 py-0 text-[8px]">
                      {ALERT_CATEGORY_META[alertCategory(alerts[0].severity)].label}
                    </Badge>
                    <span className="text-[9px] uppercase tracking-[0.08em] text-ink-faint">
                      {ALERT_SOURCE_META[alertSource(alerts[0].kind)].label}
                    </span>
                  </div>
                  <div className="mt-1 text-ink-soft">{alerts[0].title}</div>
                  <div className="mt-1 line-clamp-3 text-[10px] leading-relaxed text-ink-muted">{alerts[0].message}</div>
                  <div className="mt-2 text-[9px] text-ink-faint">{formatDateTime(alerts[0].createdAt)}</div>
                </div>
              ) : (
                <div className="text-[10px] text-ink-faint">Nenhum alerta gerado.</div>
              )}
            </CardContent>
          </Card>

          <div className="rounded-xl border border-line/70 bg-panel px-3.5 py-3 text-[10px] leading-relaxed text-ink-faint">
            O histórico é persistente e categorizado. Notificações do Windows são enviadas apenas quando o aplicativo está em execução em segundo
            plano e a opção nativa está ativa. Alertas duplicados são deduplicados pela chave de ocorrência; uma desconexão contínua gera um único
            alerta e a reconexão gera um alerta de sucesso distinto.
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Limpar todos os alertas?"
        description="O histórico de alertas será apagado. As cotas e o histórico de uso não serão alterados."
        confirmLabel="Limpar alertas"
        loading={pendingKey === "clear-alerts"}
        onConfirm={async () => {
          const result = await run("clear-alerts", () => api.clearAlerts());
          if (result) setConfirmClear(false);
        }}
      />
    </div>
  );
}

function SettingRow({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink-faint">{label}</span>
      <span className={good ? "text-success" : "text-ink-muted"}>{value}</span>
    </div>
  );
}
