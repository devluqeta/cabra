import { CircleHelp, CircleAlert, Inbox, LoaderCircle, RefreshCw } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function InfoTip({ content, className }: { content: ReactNode; className?: string }) {
  return (
    <Tooltip content={content}>
      <button
        type="button"
        tabIndex={0}
        aria-label="Mais informações"
        className={cn(
          "inline-grid h-4 w-4 place-items-center rounded-full text-ink-faint transition-colors hover:text-ink-soft",
          className,
        )}
      >
        <CircleHelp className="h-3.5 w-3.5" />
      </button>
    </Tooltip>
  );
}

export function InlineSpinner({ label = "Carregando" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs text-ink-muted">
      <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />
      {label}
    </span>
  );
}

export function ErrorNotice({
  title = "Não foi possível carregar os dados",
  message,
  onRetry,
  className,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("surface-card flex items-start gap-3 border-clay-fill/40 p-4", className)}>
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-bold text-ink">{title}</div>
        {message ? <div className="mt-0.5 break-words text-xs leading-relaxed text-ink-muted">{message}</div> : null}
      </div>
      {onRetry ? (
        <Button size="sm" variant="ghost" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          Tentar novamente
        </Button>
      ) : null}
    </div>
  );
}

export function EmptyStrip({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-5 py-9 text-center", className)}>
      <div className="mb-3 grid h-10 w-10 place-items-center rounded-xl border-2 border-line bg-panel text-ink-faint">
        <Icon className="h-[18px] w-[18px]" />
      </div>
      <div className="text-[13px] font-bold text-ink-soft">{title}</div>
      {description ? <div className="mt-1 max-w-sm text-[11px] leading-relaxed text-ink-faint">{description}</div> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
