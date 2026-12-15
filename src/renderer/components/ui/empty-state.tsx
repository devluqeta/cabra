import type { LucideIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      {Icon ? (
        <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl border-2 border-line bg-panel text-ink-faint">
          <Icon className="h-6 w-6" />
        </div>
      ) : null}
      <h3 className="font-display text-sm font-extrabold text-ink-soft">{title}</h3>
      {description ? <p className="mt-1.5 max-w-md text-xs leading-relaxed text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
