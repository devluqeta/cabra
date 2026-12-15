import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Botão "adesivo": contorno de 2 px, borda inferior mais espessa e
 * afundamento no clique — a linguagem física do design system.
 */
const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 text-[13px] font-bold tracking-[0.005em] transition-[transform,background-color,border-color,color] duration-100 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
  {
    variants: {
      variant: {
        primary:
          "border-accent-dim border-b-4 bg-accent text-accent-ink hover:bg-accent-soft active:translate-y-[2px] active:border-b-2",
        success:
          "border-success-dim border-b-4 bg-success text-white hover:brightness-110 active:translate-y-[2px] active:border-b-2",
        warning:
          "border-[#d9b000] border-b-4 bg-warning-fill text-[#4a3a00] hover:brightness-105 active:translate-y-[2px] active:border-b-2",
        secondary:
          "border-line-strong border-b-4 bg-surface text-ink hover:bg-panel active:translate-y-[2px] active:border-b-2",
        outline:
          "border-info border-b-4 bg-surface text-info hover:bg-info/10 active:translate-y-[2px] active:border-b-2",
        ghost: "border-transparent bg-transparent text-ink-muted hover:bg-panel hover:text-ink",
        subtle: "border-line bg-panel text-ink-soft hover:bg-raised hover:text-ink",
        danger:
          "border-[#8f3a26] border-b-4 bg-clay-fill text-white hover:brightness-110 active:translate-y-[2px] active:border-b-2",
      },
      size: {
        sm: "h-8 px-3",
        md: "h-9 px-3.5",
        lg: "h-11 px-5 text-[14px]",
        icon: "h-9 w-9",
        "icon-sm": "h-8 w-8",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
