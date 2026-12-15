import { Clock3, Gauge, Layers, ShieldQuestion } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ReliabilityBadge, StateBadge } from "@/components/common/status";
import { InfoTip } from "@/components/common/feedback";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import {
  LIMIT_TYPE_DESCRIPTION,
  LIMIT_TYPE_LABEL,
  UNIT_LABEL,
  formatDateTime,
  formatLimitValue,
  formatPercent,
  formatRelative,
  formatReset,
  quotaAmount,
} from "@/lib/format";
import { formatCountdown } from "@shared/quota";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";
import type { QuotaLimit } from "@shared/types";

const progressTone: Record<string, "success" | "warning" | "danger" | "neutral" | "accent"> = {
  healthy: "success",
  warning: "warning",
  critical: "danger",
  exhausted: "danger",
  unknown: "neutral",
};

export function QuotaMeter({
  limit,
  compact = false,
  showProvider = false,
  className,
  onSelect,
}: {
  limit: QuotaLimit;
  compact?: boolean;
  showProvider?: boolean;
  className?: string;
  onSelect?: (limit: QuotaLimit) => void;
}) {
  const now = useNow(15_000);
  const available = limit.percentUsed !== undefined;
  const percent = limit.percentUsed ?? 0;
  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-[13px] border border-line bg-[#0b0d12]/80 transition-colors hover:border-white/[0.13]",
        compact ? "px-3.5 py-3" : "px-4 py-3.5",
        onSelect && "cursor-pointer",
        className,
      )}
      onClick={onSelect ? () => onSelect(limit) : undefined}
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onKeyDown={
        onSelect
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(limit);
              }
            }
          : undefined
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {showProvider ? (
              <ProviderAvatar providerID={limit.providerID} name={limit.providerName} size="xs" />
            ) : null}
            <span className="truncate text-[12px] font-medium text-ink-soft">{limit.label}</span>
            <Badge variant="outline" className="px-1.5 py-0 text-[9px] tracking-[0.08em]">
              {LIMIT_TYPE_LABEL[limit.type]}
            </Badge>
            {limit.shared ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-ink-faint">
                <Layers className="h-3 w-3" />
                compartilhada
              </span>
            ) : null}
          </div>
          {!compact && limit.modelName ? (
            <div className="mt-0.5 truncate text-[10px] text-ink-faint">{limit.modelName}</div>
          ) : null}
        </div>
        <ReliabilityBadge reliability={limit.reliability} withTooltip />
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              "font-display text-[21px] font-semibold leading-none tracking-[-0.02em] tabular",
              limit.state === "healthy"
                ? "text-success"
                : limit.state === "warning"
                  ? "text-warning"
                  : limit.state === "critical" || limit.state === "exhausted"
                    ? "text-danger"
                    : "text-ink-faint",
            )}
          >
            {available ? formatPercent(limit.percentUsed, 1) : "—"}
          </span>
          <span className="text-[10px] text-ink-faint">usado</span>
        </div>
        <StateBadge state={limit.state} />
      </div>

      <div className="mt-2">
        {available ? (
          <Progress value={percent} tone={progressTone[limit.state]} />
        ) : (
          <div className="pattern-stripes h-1.5 w-full rounded-full bg-white/[0.04]" aria-hidden />
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-ink-faint">
        <span>{quotaAmount(limit)}</span>
        {limit.remaining !== undefined ? (
          <>
            <span className="text-ink-faint/50">•</span>
            <span className="text-ink-muted">{formatLimitValue(limit.remaining, limit.unit)} restantes</span>
          </>
        ) : null}
      </div>

      {!available ? (
        <div className="mt-2 flex items-center gap-1.5 text-[10px] leading-relaxed text-ink-faint">
          <ShieldQuestion className="h-3 w-3 shrink-0" />
          Percentual não disponível — nenhum valor foi presumido.
        </div>
      ) : null}

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line/60 pt-2 text-[10px] text-ink-faint">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Clock3 className="h-3 w-3 shrink-0" />
          <span className="truncate">
            {limit.resetAt ? `Renova em ${formatCountdown(limit.resetAt, new Date(now))}` : formatReset(limit.resetAt, limit.resetSource)}
          </span>
        </span>
        <InfoTip
          content={
            <div className="space-y-1">
              <div>
                <span className="text-ink">Fonte:</span> {limit.source}
              </div>
              <div>
                <span className="text-ink">Unidade:</span> {UNIT_LABEL[limit.unit]} · <span className="text-ink">Escopo:</span>{" "}
                {limit.scope}
              </div>
              <div>
                <span className="text-ink">Reset:</span> {formatReset(limit.resetAt, limit.resetSource)}
              </div>
              <div>
                <span className="text-ink">Observado:</span> {formatDateTime(limit.observedAt)} ({formatRelative(limit.observedAt, now)})
              </div>
              {limit.notes ? <div className="text-ink-muted">{limit.notes}</div> : null}
            </div>
          }
        />
      </div>
      {onSelect ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
      ) : null}
    </div>
  );
}

export function QuotaInspector({
  limit,
  open,
  onOpenChange,
}: {
  limit: QuotaLimit | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-accent-soft" />
            {limit?.label ?? "Detalhe da cota"}
          </DialogTitle>
          <DialogDescription>
            {limit
              ? `${limit.providerName}${limit.modelName ? ` · ${limit.modelName}` : ""} · ${LIMIT_TYPE_DESCRIPTION[limit.type]}`
              : "Nenhuma cota selecionada."}
          </DialogDescription>
        </DialogHeader>
        {limit ? (
          <DialogBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Detail label="Usado" value={limit.used !== undefined ? formatLimitValue(limit.used, limit.unit) : "Não informado"} />
              <Detail label="Limite" value={limit.total !== undefined ? formatLimitValue(limit.total, limit.unit) : "Não informado"} />
              <Detail
                label="Restante"
                value={limit.remaining !== undefined ? formatLimitValue(limit.remaining, limit.unit) : "Não informado"}
              />
              <Detail label="Percentual" value={limit.percentUsed !== undefined ? formatPercent(limit.percentUsed, 2) : "Não calculável"} />
              <Detail label="Período" value={limit.periodEnd ? `até ${formatDateTime(limit.periodEnd)}` : "Não informado"} />
              <Detail label="Reset" value={formatReset(limit.resetAt, limit.resetSource)} />
            </div>
            <dl className="space-y-2 rounded-xl border border-line bg-white/[0.02] p-3 text-[11px]">
              <Row label="Tipo" value={`${LIMIT_TYPE_LABEL[limit.type]} — ${LIMIT_TYPE_DESCRIPTION[limit.type]}`} />
              <Row label="Unidade" value={UNIT_LABEL[limit.unit]} />
              <Row label="Escopo" value={limit.scope} />
              <Row label="Compartilhada" value={limit.shared ? "Sim — a mesma cota vale para os modelos listados" : "Não"} />
              <Row label="Confiabilidade" value={limit.reliability.toUpperCase()} />
              <Row label="Fonte" value={limit.source} />
              <Row label="Observado em" value={formatDateTime(limit.observedAt)} />
              <Row label="Origem do reset" value={limit.resetSource} />
              {limit.accountLabel ? <Row label="Conta" value={limit.accountLabel} /> : null}
              {limit.notes ? <Row label="Observações" value={limit.notes} /> : null}
            </dl>
            {limit.raw && Object.keys(limit.raw).length ? (
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-ink-muted">Metadados brutos da fonte</div>
                <pre className="max-h-52 overflow-auto rounded-xl border border-line bg-[#080a0e] p-3 font-mono text-[10px] leading-relaxed text-ink-faint">
                  {JSON.stringify(limit.raw, null, 2)}
                </pre>
              </div>
            ) : null}
          </DialogBody>
        ) : null}
        <DialogFooter>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-9 rounded-[9px] border border-line-strong px-3.5 text-[13px] text-ink-soft hover:bg-white/[0.04]"
          >
            Fechar
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-white/[0.02] px-3 py-2.5">
      <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-ink-faint">{label}</div>
      <div className="mt-1 text-[12px] text-ink-soft">{value}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-4">
      <dt className="w-36 shrink-0 text-ink-faint">{label}</dt>
      <dd className="min-w-0 break-words text-ink-soft">{value}</dd>
    </div>
  );
}
