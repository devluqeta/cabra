import type { SemanticTone } from "@shared/semantics";

/** Semantic class helpers. Never hardcode status colors in components. */
export const dotToneClass: Record<SemanticTone, string> = {
  success: "bg-success",
  warning: "bg-warning-fill",
  danger: "bg-danger",
  neutral: "bg-ink-faint",
  info: "bg-info",
  accent: "bg-accent",
};

export const textToneClass: Record<SemanticTone, string> = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  neutral: "text-ink-faint",
  info: "text-info",
  accent: "text-accent",
};

export const chipToneClass: Record<SemanticTone, string> = {
  success: "border-success/35 bg-success/10 text-success hover:bg-success/16",
  warning: "border-warning/35 bg-warning/10 text-warning hover:bg-warning/16",
  danger: "border-danger/35 bg-danger/10 text-danger hover:bg-danger/16",
  neutral: "border-line bg-surface text-ink-muted hover:bg-panel",
  info: "border-line bg-surface text-ink-muted hover:bg-panel",
  accent: "border-accent/35 bg-accent/10 text-accent hover:bg-accent/16",
};

export const bubbleToneClass: Record<SemanticTone, string> = {
  success: "border-success/25 bg-success/10 text-success",
  warning: "border-warning/25 bg-warning/10 text-warning",
  danger: "border-danger/25 bg-danger/10 text-danger",
  neutral: "border-line bg-panel text-ink-muted",
  info: "border-line-strong bg-ink/[0.05] text-ink-muted",
  accent: "border-accent/30 bg-accent/10 text-accent",
};

export const bandToneClass: Record<SemanticTone, string> = {
  success: "border-success/25 bg-success/[0.05]",
  warning: "border-warning/25 bg-warning/[0.05]",
  danger: "border-danger/25 bg-danger/[0.06]",
  neutral: "border-line bg-panel",
  info: "border-info/30 bg-info/[0.05]",
  accent: "border-accent/30 bg-accent/[0.05]",
};

export function badgeVariantForTone(
  tone: SemanticTone,
): "success" | "warning" | "danger" | "neutral" | "info" | "accent" {
  return tone;
}
