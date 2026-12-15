import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, BellRing, CheckCheck, Settings2, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/common/page-header";
import { EmptyStrip, ErrorNotice } from "@/components/common/feedback";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { AlertList } from "@/components/alerts/alert-list";
import { useAlerts, useSettings } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { cn, errorMessage } from "@/lib/utils";
import type { AlertRecord } from "@shared/types";

type Filter = "all" | "unread" | "quota" | "system";

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "unread", label: "Não lidos" },
  { key: "quota", label: "Cotas" },
  { key: "system", label: "Sistema" },
];

function isQuotaAlert(alert: AlertRecord): boolean {
  return alert.kind === "quota.threshold" || alert.kind === "quota.exhausted" || alert.kind === "quota.reset" || alert.kind === "limit.changed";
}

export function AlertsPage() {
  const { data, isLoading, isError, error, refetch } = useAlerts();
  const { data: settings } = useSettings();
  const { run, pendingKey } = useAsyncAction();
  const [filter, setFilter] = useState<Filter>("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const alerts = data ?? [];
  const unread = alerts.filter((alert) => !alert.read && !alert.dismissed);
  const filtered = useMemo(
    () =>
      alerts.filter((alert) => {
        if (filter === "unread" && (alert.read || alert.dismissed)) return false;
        if (filter === "quota" && !isQuotaAlert(alert)) return false;
        if (filter === "system" && isQuotaAlert(alert)) return false;
        return true;
      }),
    [alerts, filter],
  );

  const alertSettings = settings?.alerts;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Central de notificações"
        title="Alertas"
        subtitle="Alertas gerados somente por dados reais: limites que cruzam patamares, cotas esgotadas, falhas de sincronização e desconexões. Notificações nativas do Windows respeitam suas configurações."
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
        <AlertStat label="Não lidos" value={unread.length} tone={unread.length ? "warning" : "neutral"} icon={BellRing} />
        <AlertStat label="Cotas" value={alerts.filter(isQuotaAlert).length} tone="accent" icon={ShieldAlert} />
        <AlertStat label="Sistema" value={alerts.filter((alert) => !isQuotaAlert(alert)).length} tone="info" icon={Bell} />
        <AlertStat label="Notificações nativas" value={alertSettings?.native ? 1 : 0} suffix={alertSettings?.native ? "ativas" : "desativadas"} tone={alertSettings?.native ? "success" : "neutral"} icon={BellRing} />
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader className="flex-wrap gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTERS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors",
                    filter === item.key
                      ? "border-accent/30 bg-accent/10 text-accent-soft"
                      : "border-transparent text-ink-muted hover:bg-ink/[0.04]",
                  )}
                >
                  {item.label}
                  {item.key === "unread" && unread.length ? (
                    <span className="text-[9px] text-danger">{unread.length}</span>
                  ) : null}
                </button>
              ))}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)} disabled={!alerts.length}>
              <Trash2 className="h-3.5 w-3.5 text-danger" />
              Limpar
            </Button>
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
                      threshold >= 90 ? "border-danger/25 bg-danger/8 text-danger" : threshold >= 70 ? "border-warning/25 bg-warning/8 text-warning" : "border-line bg-ink/[0.02] text-ink-muted",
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
                  <div className="text-ink-soft">{alerts[0].title}</div>
                  <div className="mt-1 line-clamp-3 text-[10px] leading-relaxed text-ink-muted">{alerts[0].message}</div>
                  <div className="mt-2 text-[9px] text-ink-faint">{formatDateTime(alerts[0].createdAt)}</div>
                </div>
              ) : (
                <div className="text-[10px] text-ink-faint">Nenhum alerta gerado.</div>
              )}
            </CardContent>
          </Card>

          <div className="rounded-xl border border-line/70 bg-ink/[0.015] px-3.5 py-3 text-[10px] leading-relaxed text-ink-faint">
            Notificações do Windows são enviadas apenas quando o aplicativo está em execução em segundo plano e a opção nativa está ativa. Alertas
            duplicados são deduplicados pela chave de ocorrência e pelo patamar cruzado.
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

function AlertStat({
  label,
  value,
  suffix,
  tone,
  icon: Icon,
}: {
  label: string;
  value: number;
  suffix?: string;
  tone: "neutral" | "warning" | "accent" | "info" | "success";
  icon: typeof Bell;
}) {
  const color =
    tone === "warning" ? "text-warning" : tone === "accent" ? "text-accent-soft" : tone === "info" ? "text-info" : tone === "success" ? "text-success" : "text-ink";
  const topClass =
    tone === "warning" ? "border-t-warning-fill" : tone === "accent" ? "border-t-accent" : tone === "info" ? "border-t-info" : tone === "success" ? "border-t-success" : "border-t-line-strong";
  return (
    <div className={cn("surface-card border-t-4 px-4 py-3", topClass)}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[9px] font-bold uppercase tracking-[0.1em] text-ink-muted">{label}</div>
          <div className={cn("mt-1 font-display text-[20px] font-extrabold tabular", color)}>
            {suffix ? <span className="text-[12px]">{suffix}</span> : value}
          </div>
        </div>
        <Icon className={cn("h-4 w-4", color)} />
      </div>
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
