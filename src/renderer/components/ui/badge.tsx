import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] leading-4",
  {
    variants: {
      variant: {
        neutral: "border-line bg-white/[0.035] text-ink-muted",
        accent: "border-accent/25 bg-accent/10 text-accent-soft",
        success: "border-success/25 bg-success/9 text-success",
        warning: "border-warning/25 bg-warning/9 text-warning",
        danger: "border-danger/30 bg-danger/9 text-danger",
        info: "border-info/25 bg-info/9 text-info",
        outline: "border-line-strong bg-transparent text-ink-muted",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, variant, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-90" aria-hidden /> : null}
      {children}
    </span>
  );
}
