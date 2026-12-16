export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "cabra.theme";
export const THEME_MODES: ThemeMode[] = ["light", "dark", "system"];

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

export function readStoredMode(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(stored)) return stored;
  } catch {
    // localStorage indisponível — segue o sistema
  }
  return "system";
}

export function systemPrefersDark(): boolean {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return true;
  }
}

export function resolveTheme(mode: ThemeMode, prefersDark = systemPrefersDark()): ResolvedTheme {
  if (mode === "system") return prefersDark ? "dark" : "light";
  return mode;
}

/** Aplica o tema ao documento. O tema escuro usa a classe `.dark` no <html>. */
export function applyTheme(resolved: ResolvedTheme, animate = false): void {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
  const themeColor = resolved === "dark" ? "#090909" : "#ffffff";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColor);
  if (animate) {
    root.classList.add("theme-transition");
    window.setTimeout(() => root.classList.remove("theme-transition"), 260);
  }
}

/** Executado antes da primeira pintura para evitar "flash" de tema. */
export function applyInitialTheme(): ResolvedTheme {
  const resolved = resolveTheme(readStoredMode());
  applyTheme(resolved, false);
  return resolved;
}
