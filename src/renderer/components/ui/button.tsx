import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-[13px] font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-[#0d0b18] shadow-[0_1px_0_rgba(255,255,255,.18)_inset,0_8px_24px_-12px_rgba(139,123,255,.75)] hover:bg-accent-soft active:translate-y-px",
        secondary:
          "border border-line-strong bg-elevated text-ink-soft hover:border-white/20 hover:bg-raised hover:text-ink",
        outline:
          "border border-line-strong bg-transparent text-ink-soft hover:border-white/20 hover:bg-white/[0.04] hover:text-ink",
        ghost: "text-ink-muted hover:bg-white/[0.05] hover:text-ink",
        subtle: "bg-white/[0.045] text-ink-soft hover:bg-white/[0.075] hover:text-ink",
        danger: "border border-danger/30 bg-danger/10 text-danger hover:bg-danger/16",
        success: "border border-success/25 bg-success/10 text-success hover:bg-success/16",
      },
      size: {
        sm: "h-8 px-3",
        md: "h-9 px-3.5",
        lg: "h-10 px-4",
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
