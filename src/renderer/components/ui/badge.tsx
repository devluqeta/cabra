import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Tons do Red Neon na marca e neutros na estrutura. Estados operacionais
 * (success/warning/danger/info) usam tokens semânticos e nunca dependem só
 * da cor: sempre acompanham ícone e texto.
 */
const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase leading-4 tracking-[0.08em]",
  {
    variants: {
      variant: {
        neutral: "border-line bg-panel text-ink-muted",
        accent: "border-accent/40 bg-accent/12 text-accent",
        success: "border-success/35 bg-success/10 text-success",
        warning: "border-warning-fill/45 bg-warning-fill/12 text-warning",
        danger: "border-clay-fill/40 bg-clay-fill/12 text-danger",
        info: "border-line-strong/70 bg-ink/[0.05] text-ink-muted",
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
