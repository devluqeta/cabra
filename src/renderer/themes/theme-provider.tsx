import * as React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  applyTheme,
  isThemeMode,
  readStoredMode,
  resolveTheme,
  systemPrefersDark,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemeMode,
} from "@/themes/theme";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = React.useState<ThemeMode>(() => readStoredMode());
  const [resolved, setResolved] = React.useState<ResolvedTheme>(() => resolveTheme(readStoredMode()));

  React.useEffect(() => {
    const apply = () => {
      const next = resolveTheme(mode);
      setResolved(next);
      applyTheme(next, true);
    };
    apply();
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignora indisponibilidade do localStorage
    }
    if (mode !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => apply();
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [mode]);

  const setMode = React.useCallback((next: ThemeMode) => {
    if (isThemeMode(next)) setModeState(next);
  }, []);

  const toggle = React.useCallback(() => {
    const current = resolveTheme(mode, systemPrefersDark());
    setModeState(current === "dark" ? "light" : "dark");
  }, [mode]);

  const value = React.useMemo(() => ({ mode, resolved, setMode, toggle }), [mode, resolved, setMode, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = React.useContext(ThemeContext);
  if (!context) throw new Error("useTheme precisa estar dentro de <ThemeProvider>.");
  return context;
}

const OPTIONS: Array<{ mode: ThemeMode; label: string; icon: typeof Sun }> = [
  { mode: "light", label: "Tema claro", icon: Sun },
  { mode: "dark", label: "Tema escuro", icon: Moon },
  { mode: "system", label: "Seguir o sistema", icon: Monitor },
];

/**
 * Seletor de tema em três estados (claro · escuro · automático).
 * Controle segmentado no estilo "adesivo" do design system — sem vidro.
 */
export function ThemeToggle({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { mode, setMode } = useTheme();
  return (
    <div
      role="group"
      aria-label="Aparência"
      className={cn("inline-flex items-center gap-0.5 rounded-full border-2 border-line bg-panel p-[3px]", className)}
    >
      {OPTIONS.map(({ mode: option, label, icon: Icon }) => {
        const active = mode === option;
        return (
          <Tooltip key={option} content={label}>
            <button
              type="button"
              onClick={() => setMode(option)}
              aria-pressed={active}
              aria-label={label}
              className={cn(
                "relative grid place-items-center rounded-full transition-colors",
                compact ? "h-7 w-7" : "h-8 w-8",
                active
                  ? "bg-accent text-accent-ink ring-2 ring-inset ring-accent-dim"
                  : "text-ink-muted hover:bg-surface hover:text-ink",
              )}
            >
              <Icon className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
