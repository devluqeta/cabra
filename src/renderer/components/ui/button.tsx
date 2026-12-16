import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Botão do design system Red Neon: contorno fino, cantos suaves, feedback
 * físico discreto (afunda 1 px) e brilho vermelho neon nos estados interativos.
 */
const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl border text-[13px] font-bold tracking-[0.005em] transition-[transform,background-color,border-color,color,box-shadow] duration-150 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
  {
    variants: {
      variant: {
        primary:
          "border-transparent bg-accent text-accent-ink hover:bg-accent-soft hover:shadow-[0_0_0_3px_var(--cabra-glow)] active:translate-y-[1px]",
        success:
          "border-transparent bg-success text-on-danger hover:bg-accent-soft active:translate-y-[1px]",
        warning:
          "border-transparent bg-warning-fill text-night hover:brightness-110 active:translate-y-[1px]",
        secondary:
          "border-line-strong bg-surface text-ink hover:border-accent/60 hover:bg-panel active:translate-y-[1px]",
        outline:
          "border-accent/60 bg-transparent text-accent hover:bg-accent/10 hover:border-accent active:translate-y-[1px]",
        ghost: "border-transparent bg-transparent text-ink-muted hover:bg-panel hover:text-ink",
        subtle: "border-line bg-panel text-ink-soft hover:bg-raised hover:text-ink",
        danger:
          "border-transparent bg-clay-fill text-on-danger hover:brightness-110 hover:shadow-[0_0_0_3px_var(--cabra-glow)] active:translate-y-[1px]",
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
