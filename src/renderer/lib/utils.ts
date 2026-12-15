import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function shortId(value: string | undefined, length = 8): string {
  if (!value) return "—";
  return value.length > length + 1 ? `${value.slice(0, length)}…` : value;
}

export function plural(value: number, singular: string, pluralForm: string): string {
  return `${value.toLocaleString("pt-BR")} ${value === 1 ? singular : pluralForm}`;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return cleanErrorMessage(error.message);
  if (typeof error === "string") return cleanErrorMessage(error);
  return "Ocorreu um erro inesperado.";
}

function cleanErrorMessage(message: string): string {
  return message
    .replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, "")
    .replace(/^Error:\s*/i, "")
    .trim();
}

export function percentTone(percent: number | undefined): "success" | "warning" | "danger" | "neutral" {
  if (percent === undefined || !Number.isFinite(percent)) return "neutral";
  if (percent >= 90) return "danger";
  if (percent >= 70) return "warning";
  return "success";
}
