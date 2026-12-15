import * as ProgressPrimitive from "@radix-ui/react-progress";
import * as React from "react";
import { cn } from "@/lib/utils";

interface ProgressProps extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> {
  value?: number;
  tone?: "accent" | "success" | "warning" | "danger" | "neutral" | "info" | "spark";
  indeterminate?: boolean;
}

const toneClass: Record<NonNullable<ProgressProps["tone"]>, string> = {
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning-fill",
  danger: "bg-clay-fill",
  neutral: "bg-ink-faint",
  info: "bg-info",
  spark: "bg-spark",
};

export function Progress({ value, tone = "accent", indeterminate, className, ...props }: ProgressProps) {
  const safe = value === undefined ? 0 : Math.max(0, Math.min(100, value));
  return (
    <ProgressPrimitive.Root
      className={cn("relative h-2.5 w-full overflow-hidden rounded-full bg-line", className)}
      value={safe}
      {...props}
    >
      {indeterminate ? (
        <div className={cn("pattern-stripes absolute inset-0 opacity-50", className)} />
      ) : (
        <ProgressPrimitive.Indicator
          className={cn("h-full rounded-full transition-[width] duration-700 ease-out", toneClass[tone])}
          style={{ width: `${safe}%` }}
        />
      )}
    </ProgressPrimitive.Root>
  );
}
