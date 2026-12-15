import { BrowserWindow, Menu, Tray, app, nativeImage, nativeTheme, session, shell } from "electron";
import path from "node:path";
import fs from "node:fs";
import { AppContext, createDpapiCipher } from "./app-context";
import { registerIpc } from "./ipc";
import { safeErrorMessage } from "./lib/errors";
import { migrateLegacyUserData } from "./lib/data-migration";

const APP_ID = "com.devluqeta.opencodecontrolcenter";
const isDevelopment = Boolean(process.env.VITE_DEV_SERVER_URL) || !app.isPackaged;
const startedAt = new Date().toISOString();

app.setAppUserModelId(APP_ID);
app.commandLine.appendSwitch("disable-features", "HardwareMediaKeyHandling");

let mainWindow: BrowserWindow | null = null;
let context: AppContext | null = null;
let tray: Tray | null = null;
let quitting = false;
let disposeIpc: (() => void) | null = null;
let unsubscribeEvents: (() => void) | null = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => showWindow());
  app.whenReady().then(bootstrap).catch((error) => {
    console.error(safeErrorMessage(error));
    app.quit();
  });
}

async function bootstrap(): Promise<void> {
  nativeTheme.themeSource = "system";
  app.setName("Cabra");
  Menu.setApplicationMenu(null);
  configurePermissions();
  // Allow an isolated profile (clean-install tests). Never required for normal use.
  const overrideDataDir = process.env.OCC_DATA_DIR;
  if (overrideDataDir) {
    try {
      fs.mkdirSync(overrideDataDir, { recursive: true });
      app.setPath("userData", overrideDataDir);
    } catch {
      // fall back to the default profile
    }
  } else {
    migrateUserData();
  }
  const dataDir = app.getPath("userData");
  const cipher = createDpapiCipher();
  context = new AppContext({
    dataDir,
    appVersion: app.getVersion(),
    isPackaged: app.isPackaged,
    startedAt,
    cipher,
    onOpenWindow: () => showWindow(),
  });
  if (!context.vault.isAvailable()) {
    context.logger.warn("Criptografia do sistema operacional indisponível; credenciais não serão gravadas.");
  }
  createWindow();
  createTray();
  disposeIpc = registerIpc(context, () => mainWindow);
  unsubscribeEvents = context.onEvent((event) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send("occ:event", event);
    if (event.type === "alert" && !mainWindow.isFocused()) {
      mainWindow.flashFrame(true);
    }
    if (event.type === "data-changed" && /monitor-pause|settings/.test(event.reason ?? "")) {
      refreshTrayMenu();
    }
  });
  applyLoginItem(context.getSettings().startup.launchAtLogin);
  await context.start().catch((error) => {
    context?.logger.warn("Falha ao iniciar serviços de monitoramento", { error: safeErrorMessage(error) });
  });
  refreshTrayMenu();
  if (!process.argv.includes("--hidden")) {
    showWindow();
  }
}

function configurePermissions(): void {
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = { ...(details.responseHeaders ?? {}) };
    if (!isDevelopment || !details.url.startsWith("http://localhost:5173")) {
      headers["Cross-Origin-Opener-Policy"] = ["same-origin"];
      headers["X-Content-Type-Options"] = ["nosniff"];
    }
    callback({ responseHeaders: headers });
  });
}

/**
 * Migração de identidade segura.
 *
 * Se o diretório de dados do Electron mudar por causa do novo nome do produto,
 * copiamos o banco, o cofre DPAPI (blobs cifrados) e os logs do perfil anterior
 * para o novo, sem apagar nada na origem. Se qualquer etapa falhar, o perfil
 * antigo permanece intacto e o aplicativo continua utilizável.
 */
function migrateUserData(): void {
  try {
    const appData = app.getPath("appData");
    const legacy = path.join(appData, "opencode-control-center");
    const current = app.getPath("userData");
    // Best-effort: nunca impede a inicialização e nunca apaga a origem.
    migrateLegacyUserData(legacy, current);
  } catch {
    // ignora falhas de migração
  }
}

function createWindow(): void {
  const iconPath = findResource("icon.png");
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 960,
    minWidth: 360,
    minHeight: 640,
    show: false,
    backgroundColor: "#04140d",
    title: "Cabra",
    icon: iconPath ?? undefined,
    autoHideMenuBar: true,
    titleBarStyle: process.platform === "win32" ? "hidden" : "default",
    titleBarOverlay:
      process.platform === "win32"
        ? { color: "#04140d", symbolColor: "#d7f2e2", height: 46 }
        : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      devTools: isDevelopment,
      backgroundThrottling: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    if (!process.argv.includes("--hidden")) showWindow();
  });
  mainWindow.on("close", (event) => {
    if (quitting) return;
    const settings = context?.getSettings();
    if (settings?.startup.minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
      return;
    }
    quitting = true;
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
  mainWindow.on("focus", () => mainWindow?.flashFrame(false));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    const allowed = process.env.VITE_DEV_SERVER_URL && url.startsWith(process.env.VITE_DEV_SERVER_URL);
    if (!allowed) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-attach-webview", (event) => event.preventDefault());
  if (isDevelopment) {
    mainWindow.webContents.on("before-input-event", (event, input) => {
      if (input.type === "keyDown" && (input.key === "F12" || (input.control && input.shift && input.key.toLowerCase() === "i"))) {
        mainWindow?.webContents.toggleDevTools();
        event.preventDefault();
      }
    });
  }

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    const file = path.join(__dirname, "..", "dist", "index.html");
    if (!fs.existsSync(file)) {
      void mainWindow.loadURL(
        `data:text/html;charset=utf-8,${encodeURIComponent(
          "<body style='background:#04140d;color:#eef8f1;font-family:Nunito,Segoe UI;padding:48px'><h1>Cabra</h1><p>Build do renderer não encontrado. Execute <code>npm run build</code>.</p></body>",
        )}`,
      );
    } else {
      void mainWindow.loadFile(file);
    }
  }
}

function createTray(): void {
  const trayPath = findResource(process.platform === "win32" ? "tray.png" : "tray@2x.png") ?? findResource("tray.png");
  const image = trayPath ? nativeImage.createFromPath(trayPath) : nativeImage.createEmpty();
  tray = new Tray(image.resize({ width: 16, height: 16 }));
  tray.setToolTip("Cabra");
  refreshTrayMenu();
  tray.on("double-click", () => showWindow());
}

function refreshTrayMenu(): void {
  if (!tray || !context) return;
  const paused = context.monitor.isPaused();
  tray.setToolTip(paused ? "Cabra — monitoramento pausado" : "Cabra");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Abrir painel", click: () => showWindow() },
      { type: "separator" },
      {
        label: paused ? "Retomar monitoramento" : "Pausar monitoramento",
        click: () => {
          void context?.setMonitoringPaused(!paused);
          refreshTrayMenu();
        },
      },
      {
        label: "Sincronizar agora",
        click: () => {
          void context?.syncNow();
          showWindow();
        },
      },
      { type: "separator" },
      { label: "Sair", click: () => app.quit() },
    ]),
  );
}

function showWindow(): void {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function applyLoginItem(launchAtLogin: boolean): void {
  try {
    app.setLoginItemSettings({
      openAtLogin: launchAtLogin,
      args: launchAtLogin ? ["--hidden"] : [],
    });
  } catch (error) {
    context?.logger.warn("Não foi possível configurar início automático", { error: safeErrorMessage(error) });
  }
}

function findResource(name: string): string | null {
  const candidates = [
    path.join(process.resourcesPath ?? "", "app-resources", name),
    path.join(process.resourcesPath ?? "", name),
    path.join(__dirname, "..", "resources", name),
  ];
  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) return candidate;
    } catch {
      // ignore
    }
  }
  return null;
}

app.on("activate", () => {
  if (!mainWindow) createWindow();
  else showWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  quitting = true;
  unsubscribeEvents?.();
  unsubscribeEvents = null;
  disposeIpc?.();
  disposeIpc = null;
  tray?.destroy();
  tray = null;
  context?.shutdown();
  context = null;
});

process.on("uncaughtException", (error) => {
  const message = safeErrorMessage(error);
  try {
    context?.logger.error("Exceção não tratada", { error: message });
  } catch {
    console.error(message);
  }
});

process.on("unhandledRejection", (reason) => {
  const message = safeErrorMessage(reason);
  try {
    context?.logger.error("Promessa rejeitada sem tratamento", { error: message });
  } catch {
    console.error(message);
  }
});
