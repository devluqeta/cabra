import { Radio } from "lucide-react";
import { EmptyStrip } from "@/components/common/feedback";
import { useNow } from "@/hooks/use-now";
import { ACTIVITY_LABEL, SOURCE_LABEL, formatDateTime, formatRelative, formatTime, severityDot, severityText } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActivityEvent } from "@shared/types";

export function ActivityTimeline({
  events,
  emptyTitle = "Nenhum evento registro",
  emptyDescription,
  showProvider = true,
  className,
}: {
  events: ActivityEvent[];
  emptyTitle?: string;
  emptyDescription?: string;
  showProvider?: boolean;
  className?: string;
}) {
  const now = useNow(10_000);
  if (!events.length) {
    return <EmptyStrip icon={Radio} title={emptyTitle} description={emptyDescription} />;
  }
  return (
    <div className={cn("relative", className)}>
      {events.map((event, index) => (
        <div key={event.id} className="relative flex gap-3 pb-3.5 last:pb-0">
          {index < events.length - 1 ? <span className="absolute left-[5.5px] top-4 h-full w-px bg-line" aria-hidden /> : null}
          <span
            className={cn(
              "relative mt-[7px] h-[12px] w-[12px] shrink-0 rounded-full border-[3px] border-canvas",
              severityDot(event.severity),
            )}
          />
          <div className="min-w-0 flex-1 rounded-lg border border-transparent px-2 py-1 transition-colors hover:border-line hover:bg-white/[0.02]">
            <div className="flex items-baseline justify-between gap-3">
              <div className="min-w-0 truncate text-[11px] font-medium text-ink-soft">{event.title}</div>
              <div className="flex shrink-0 items-center gap-2 text-[9px] text-ink-faint">
                <span className="hidden tabular sm:inline">{formatTime(event.at)}</span>
                <span>{formatRelative(event.at, now)}</span>
              </div>
            </div>
            {event.detail ? <div className="mt-0.5 text-[10px] leading-relaxed text-ink-muted">{event.detail}</div> : null}
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] text-ink-faint">
              <span className={cn("font-medium", severityText(event.severity))}>{ACTIVITY_LABEL[event.kind]}</span>
              <span className="text-ink-faint/40">·</span>
              <span>{SOURCE_LABEL[event.source]}</span>
              {event.providerID && showProvider ? (
                <>
                  <span className="text-ink-faint/40">·</span>
                  <span className="truncate">{event.providerID}</span>
                </>
              ) : null}
              {event.modelID ? (
                <>
                  <span className="text-ink-faint/40">·</span>
                  <span className="max-w-[220px] truncate font-mono">{event.modelID}</span>
                </>
              ) : null}
              {event.sessionID ? (
                <>
                  <span className="text-ink-faint/40">·</span>
                  <span className="font-mono">sessão {event.sessionID.slice(0, 8)}</span>
                </>
              ) : null}
              {Object.entries(event.metadata ?? {})
                .slice(0, 3)
                .map(([key, value]) => (
                  <span key={key} className="rounded border border-line bg-white/[0.02] px-1.5 py-px font-mono">
                    {key}={String(value)}
                  </span>
                ))}
              <span className="ml-auto hidden text-[8px] text-ink-faint/60 sm:inline">{formatDateTime(event.at)}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
