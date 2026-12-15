import * as ProgressPrimitive from "@radix-ui/react-progress";
import * as React from "react";
import { cn } from "@/lib/utils";

interface ProgressProps extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> {
  value?: number;
  tone?: "accent" | "success" | "warning" | "danger" | "neutral" | "info";
  indeterminate?: boolean;
}

const toneClass: Record<NonNullable<ProgressProps["tone"]>, string> = {
  accent: "bg-gradient-to-r from-accent-dim via-accent to-accent-soft",
  success: "bg-gradient-to-r from-[#1b9e70] to-success",
  warning: "bg-gradient-to-r from-[#b47a25] to-warning",
  danger: "bg-gradient-to-r from-[#b43e50] to-danger",
  neutral: "bg-ink-faint",
  info: "bg-gradient-to-r from-[#2f6bc0] to-info",
};

export function Progress({ value, tone = "accent", indeterminate, className, ...props }: ProgressProps) {
  const safe = value === undefined ? 0 : Math.max(0, Math.min(100, value));
  return (
    <ProgressPrimitive.Root
      className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]", className)}
      value={safe}
      {...props}
    >
      {indeterminate ? (
        <div className={cn("pattern-stripes absolute inset-0 opacity-40", className)} />
      ) : (
        <ProgressPrimitive.Indicator
          className={cn("h-full rounded-full transition-[width] duration-700 ease-out", toneClass[tone])}
          style={{ width: `${safe}%` }}
        />
      )}
    </ProgressPrimitive.Root>
  );
}
