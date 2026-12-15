import { beforeEach, describe, expect, it } from "vitest";
import {
  applyTheme,
  isThemeMode,
  readStoredMode,
  resolveTheme,
  THEME_STORAGE_KEY,
} from "../src/renderer/themes/theme";

// Ambiente mínimo de DOM para exercitar o ThemeProvider sem jsdom.
const store = new Map<string, string>();
const classes = new Set<string>();
const dataset: Record<string, string> = {};

beforeEach(() => {
  store.clear();
  classes.clear();
  for (const key of Object.keys(dataset)) delete dataset[key];
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
  };
  (globalThis as unknown as { document: unknown }).document = {
    documentElement: {
      classList: {
        toggle: (name: string, on?: boolean) => {
          if (on) classes.add(name);
          else classes.delete(name);
        },
        contains: (name: string) => classes.has(name),
        add: (name: string) => classes.add(name),
        remove: (name: string) => classes.delete(name),
      },
      dataset,
      style: {} as Record<string, string>,
    },
    querySelector: () => null,
  };
});

describe("Tema claro / escuro / automático", () => {
  it("valida os modos aceitos", () => {
    expect(isThemeMode("light")).toBe(true);
    expect(isThemeMode("dark")).toBe(true);
    expect(isThemeMode("system")).toBe(true);
    expect(isThemeMode("neon")).toBe(false);
    expect(isThemeMode(null)).toBe(false);
  });

  it("resolve o modo automático conforme a preferência do sistema", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("persiste a preferência e a recupera após 'reiniciar'", () => {
    expect(readStoredMode()).toBe("system");
    store.set(THEME_STORAGE_KEY, "dark");
    expect(readStoredMode()).toBe("dark");
    store.set(THEME_STORAGE_KEY, "valor-invalido");
    expect(readStoredMode()).toBe("system");
  });

  it("aplica e remove a classe .dark de forma coerente", () => {
    applyTheme("dark", false);
    expect(classes.has("dark")).toBe(true);
    expect(dataset.theme).toBe("dark");
    applyTheme("light", false);
    expect(classes.has("dark")).toBe(false);
    expect(dataset.theme).toBe("light");
  });
});
