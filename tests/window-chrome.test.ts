import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  TITLEBAR_HEIGHT,
  WINDOW_CONTROLS_WIDTH,
  usesNativeWindowControls,
  windowChromeOptions,
} from "../src/shared/window";

const root = process.cwd();

describe("window chrome — uma única arquitetura de controles", () => {
  it("usa o overlay nativo do Windows com altura igual à primeira linha do cabeçalho", () => {
    const options = windowChromeOptions("win32");
    expect(options.titleBarStyle).toBe("hidden");
    expect(options.titleBarOverlay).toEqual({
      color: "#000000",
      symbolColor: "#ffffff",
      height: TITLEBAR_HEIGHT,
    });
    expect(usesNativeWindowControls("win32")).toBe(true);
  });

  it("mantém a barra nativa nos demais sistemas, sem overlay", () => {
    for (const platform of ["darwin", "linux"]) {
      const options = windowChromeOptions(platform);
      expect(options.titleBarStyle).toBe("default");
      expect(options.titleBarOverlay).toBeUndefined();
      expect(usesNativeWindowControls(platform)).toBe(false);
    }
  });

  it("reserva a largura dos controles sem brigar com classes responsivas", () => {
    const topbar = fs.readFileSync(
      path.join(root, "src", "renderer", "components", "layout", "topbar.tsx"),
      "utf8",
    );
    expect(topbar).toContain("WINDOW_CONTROLS_WIDTH");
    expect(topbar).toContain("paddingRight");
    expect(topbar).toContain("TITLEBAR_HEIGHT");
    // A reserva precisa ser inline: `pr-[148px]` perdia para `sm:px-4` na
    // ordem gerada pelo Tailwind e os botões nativos cobriam o relógio.
    expect(topbar).not.toContain("pr-[148px]");
  });

  it("não adiciona controles customizados via IPC concorrendo com o overlay nativo", () => {
    const preload = fs.readFileSync(path.join(root, "src", "main", "preload.ts"), "utf8");
    const main = fs.readFileSync(path.join(root, "src", "main", "index.ts"), "utf8");
    for (const pattern of ["window:minimize", "window:maximize", "window:close", "minimizeWindow", "maximizeWindow"]) {
      expect(preload).not.toContain(pattern);
      expect(main).not.toContain(pattern);
    }
    expect(main).toContain("windowChromeOptions(process.platform)");
  });

  it("mantém o cabeçalho dentro da altura reservada", () => {
    const topbar = fs.readFileSync(
      path.join(root, "src", "renderer", "components", "layout", "topbar.tsx"),
      "utf8",
    );
    const firstRow = topbar.slice(topbar.indexOf("drag-region"), topbar.indexOf("no-drag flex shrink-0"));
    expect(firstRow).toContain("h-[52px]");
    expect(WINDOW_CONTROLS_WIDTH).toBeGreaterThan(120);
    expect(TITLEBAR_HEIGHT).toBe(52);
  });
});
