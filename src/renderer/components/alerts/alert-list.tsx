import { ArrowUpRight, Bell, CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyStrip } from "@/components/common/feedback";
import { useNow } from "@/hooks/use-now";
import { alertTone, formatDateTime, formatRelative } from "@/lib/format";
import { badgeVariantForTone, chipToneClass } from "@/lib/tone";
import { cn } from "@/lib/utils";
import {
  ALERT_CATEGORY_META,
  ALERT_SOURCE_META,
  alertSource,
  alertSourcePath,
} from "@shared/semantics";
import type { AlertRecord } from "@shared/types";

function AlertIcon({ severity }: { severity: AlertRecord["severity"] }) {
  if (severity === "error") return <CircleAlert className="h-3.5 w-3.5" />;
  if (severity === "warning") return <TriangleAlert className="h-3.5 w-3.5" />;
  if (severity === "success") return <CircleCheck className="h-3.5 w-3.5" />;
  if (severity === "info") return <Info className="h-3.5 w-3.5" />;
  return <Bell className="h-3.5 w-3.5" />;
}

export function AlertList({
  alerts,
  onMarkRead,
  markingId,
  className,
}: {
  alerts: AlertRecord[];
  onMarkRead: (id: string) => void;
  markingId?: string | null;
  className?: string;
}) {
  const now = useNow(15_000);
  if (!alerts.length) {
    return (
      <EmptyStrip
        icon={CircleCheck}
        title="Nenhum alerta"
        description="Alertas são gerados apenas por dados reais: limites que cruzam os patamares configurados, falhas de sincronização e desconexões."
      />
    );
  }
  return (
    <div className={cn("space-y-2", className)}>
      {alerts.map((alert) => {
        const category = ALERT_CATEGORY_META[alert.severity];
        const sourceKey = alertSource(alert.kind);
        const source = ALERT_SOURCE_META[sourceKey];
        const sourcePath = alertSourcePath(alert);
        return (
          <div
            key={alert.id}
            className={cn(
              "rounded-xl border px-3.5 py-3 transition-colors",
              alertTone(alert.severity),
              alert.read && "opacity-65",
            )}
          >
            <div className="flex items-start gap-2.5">
              <span
                className={cn(
                  "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border",
                  chipToneClass[category.tone],
                )}
              >
                <AlertIcon severity={alert.severity} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] font-medium text-ink-soft">{alert.title}</span>
                  <Badge variant={badgeVariantForTone(category.tone)} className="px-1.5 py-0 text-[8px] tracking-normal">
                    {category.label}
                  </Badge>
                  {!alert.read ? (
                    <Badge variant="warning" className="px-1.5 py-0 text-[8px] tracking-normal">
                      novo
                    </Badge>
                  ) : (
                    <Badge variant="neutral" className="px-1.5 py-0 text-[8px] tracking-normal">
                      lido
                    </Badge>
                  )}
                  {alert.threshold !== undefined ? (
                    <span className="rounded border border-current/25 px-1.5 py-0 text-[8px] font-semibold tabular">
                      {alert.threshold}%
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 text-[11px] leading-relaxed text-ink-muted">{alert.message}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[9px] text-ink-faint">
                  <span className={cn("font-semibold uppercase tracking-[0.08em]", source.tone === "danger" ? "text-danger" : source.tone === "warning" ? "text-warning" : "text-ink-muted")}>
                    {source.label}
                  </span>
                  <span className="text-ink-faint/40">·</span>
                  <span>{formatDateTime(alert.createdAt)}</span>
                  <span className="text-ink-faint/40">·</span>
                  <span>{formatRelative(alert.createdAt, now)}</span>
                  {alert.providerID ? (
                    <>
                      <span className="text-ink-faint/40">·</span>
                      <span>{alert.providerID}</span>
                    </>
                  ) : null}
                  {alert.modelID ? (
                    <>
                      <span className="text-ink-faint/40">·</span>
                      <span className="max-w-[220px] truncate font-mono">{alert.modelID}</span>
                    </>
                  ) : null}
                  {alert.nativeShown ? (
                    <>
                      <span className="text-ink-faint/40">·</span>
                      <span>notificação do Windows exibida</span>
                    </>
                  ) : null}
                  {sourcePath ? (
                    <>
                      <span className="text-ink-faint/40">·</span>
                      <Link
                        to={sourcePath}
                        className="inline-flex items-center gap-0.5 font-semibold text-ink-muted transition-colors hover:text-ink"
                      >
                        Abrir origem
                        <ArrowUpRight className="h-2.5 w-2.5" />
                      </Link>
                    </>
                  ) : null}
                </div>
              </div>
              {!alert.read ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="shrink-0"
                  onClick={() => onMarkRead(alert.id)}
                  loading={markingId === alert.id}
                >
                  Marcar lido
                </Button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
