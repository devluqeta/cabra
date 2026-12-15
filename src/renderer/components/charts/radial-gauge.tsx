import { useId } from "react";
import { cn } from "@/lib/utils";
import type { QuotaState } from "@shared/types";

const TONE_STROKE: Record<QuotaState, string> = {
  healthy: "#42dda0",
  warning: "#f2b45c",
  critical: "#ff6f80",
  exhausted: "#ff6f80",
  unknown: "#4b5062",
};

const TONE_TEXT: Record<QuotaState, string> = {
  healthy: "text-success",
  warning: "text-warning",
  critical: "text-danger",
  exhausted: "text-danger",
  unknown: "text-ink-faint",
};

export interface RadialGaugeProps {
  /** Percentage 0–100. Undefined renders an "unknown" track with no fill. */
  value: number | undefined;
  state?: QuotaState;
  label?: string;
  centerLabel?: string;
  centerSub?: string;
  size?: number;
  thickness?: number;
  className?: string;
  onClick?: () => void;
  title?: string;
}

export function RadialGauge({
  value,
  state,
  label,
  centerLabel,
  centerSub,
  size = 116,
  thickness = 9,
  className,
  onClick,
  title,
}: RadialGaugeProps) {
  const gradientId = useId().replace(/[:]/g, "");
  const stroke = TONE_STROKE[state ?? "unknown"];
  const known = value !== undefined && Number.isFinite(value);
  const clamped = known ? Math.max(0, Math.min(100, value)) : 0;
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (clamped / 100) * circumference;
  const text = centerLabel ?? (known ? `${Math.round(clamped)}%` : "—");
  const interactive = Boolean(onClick);

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-1.5 text-center",
        interactive && "cursor-pointer outline-none transition-transform hover:scale-[1.02] focus-visible:scale-[1.02]",
        className,
      )}
      style={{ width: size }}
      onClick={onClick}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      title={title}
    >
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={stroke} stopOpacity={0.95} />
              <stop offset="100%" stopColor={stroke} stopOpacity={0.55} />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={thickness}
          />
          {known ? (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={thickness}
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circumference}`}
              style={{ transition: "stroke-dasharray 700ms cubic-bezier(0.22, 1, 0.36, 1)" }}
            />
          ) : (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.09)"
              strokeWidth={thickness}
              strokeDasharray="2 6"
              strokeLinecap="round"
            />
          )}
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center">
            <span className={cn("font-display font-semibold tabular leading-none tracking-[-0.02em]", known ? TONE_TEXT[state ?? "unknown"] : "text-ink-faint")} style={{ fontSize: Math.max(15, size * 0.2) }}>
              {text}
            </span>
            {centerSub ? <span className="mt-0.5 text-[9px] text-ink-faint">{centerSub}</span> : null}
          </div>
        </div>
      </div>
      {label ? <span className="line-clamp-2 max-w-full px-1 text-[10px] leading-tight text-ink-muted">{label}</span> : null}
    </div>
  );
}