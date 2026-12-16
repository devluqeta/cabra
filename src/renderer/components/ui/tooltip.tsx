import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import * as React from "react";
import { cn } from "@/lib/utils";

export const TooltipProvider = TooltipPrimitive.Provider;

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  delay?: number;
  className?: string;
}

export function Tooltip({ content, children, side = "top", delay = 250, className }: TooltipProps) {
  if (!content) return <>{children}</>;
  return (
    <TooltipPrimitive.Root delayDuration={delay}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={7}
          collisionPadding={10}
          className={cn(
            "z-50 max-w-[290px] rounded-lg border border-graphite bg-night px-3 py-2 text-[11px] font-medium leading-relaxed text-white shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)]",
            className,
          )}
        >
          {content}
          <TooltipPrimitive.Arrow className="fill-[#090909]" width={11} height={6} />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
