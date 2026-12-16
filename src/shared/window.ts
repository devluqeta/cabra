/**
 * Window chrome contract shared by the main process and the renderer.
 *
 * Cabra uses exactly one window-control architecture: on Windows the native
 * Electron title-bar overlay (no custom IPC controls). The renderer reserves
 * the same width reported here so native buttons never overlap the header.
 * On other platforms the operating system keeps its own title bar.
 */
export const WINDOW_CONTROLS_WIDTH = 148;
export const TITLEBAR_HEIGHT = 52;

export interface WindowChromeOptions {
  titleBarStyle: "hidden" | "default";
  titleBarOverlay?: {
    color: string;
    symbolColor: string;
    height: number;
  };
}

export function windowChromeOptions(platform: string): WindowChromeOptions {
  if (platform === "win32") {
    return {
      titleBarStyle: "hidden",
      titleBarOverlay: {
        color: "#000000",
        symbolColor: "#ffffff",
        height: TITLEBAR_HEIGHT,
      },
    };
  }
  return { titleBarStyle: "default" };
}

export function usesNativeWindowControls(platform: string): boolean {
  return platform === "win32";
}
