import { cn } from "@/lib/utils";
import type { Period } from "@shared/types";

const OPTIONS: Array<{ value: Period; label: string; short: string }> = [
  { value: "today", label: "Hoje", short: "Hoje" },
  { value: "24h", label: "24 horas", short: "24h" },
  { value: "7d", label: "7 dias", short: "7d" },
  { value: "30d", label: "30 dias", short: "30d" },
  { value: "month", label: "Este mês", short: "Mês" },
  { value: "custom", label: "Personalizado", short: "Custom" },
];

export function PeriodPicker({
  value,
  onChange,
  includeCustom = false,
  className,
}: {
  value: Period;
  onChange: (period: Period) => void;
  includeCustom?: boolean;
  className?: string;
}) {
  const options = includeCustom ? OPTIONS : OPTIONS.filter((option) => option.value !== "custom");
  return (
    <div
      role="group"
      aria-label="Período"
      className={cn("inline-flex h-9 items-center gap-0.5 rounded-xl border-2 border-line bg-panel p-0.5", className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          className={cn(
            "h-7 rounded-lg px-2.5 text-[11px] font-bold transition-colors",
            value === option.value
              ? "bg-surface text-ink ring-2 ring-inset ring-line-strong"
              : "text-ink-muted hover:bg-surface hover:text-ink",
          )}
        >
          <span className="hidden sm:inline">{option.label}</span>
          <span className="sm:hidden">{option.short}</span>
        </button>
      ))}
    </div>
  );
}
