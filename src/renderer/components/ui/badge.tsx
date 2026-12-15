import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border-2 px-2 py-0.5 text-[10px] font-bold uppercase leading-4 tracking-[0.08em]",
  {
    variants: {
      variant: {
        neutral: "border-line bg-panel text-ink-muted",
        accent: "border-accent/45 bg-accent/15 text-accent-soft",
        success: "border-success/40 bg-success/12 text-success",
        warning: "border-warning-fill/70 bg-warning-fill/20 text-warning",
        danger: "border-clay-fill/45 bg-clay-fill/14 text-danger",
        info: "border-info/40 bg-info/12 text-info",
        spark: "border-spark/45 bg-spark/12 text-spark-ink",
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
