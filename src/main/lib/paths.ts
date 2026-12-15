import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface OpenCodePaths {
  homeDir: string;
  configDir: string;
  serviceFile: string;
  authFile: string;
  dataDir: string;
  databasePath: string;
  desktopConfigDir: string;
  cliPath: string | null;
  desktopPath: string | null;
}

export function getOpenCodePaths(): OpenCodePaths {
  const homeDir = os.homedir();
  const configDir = path.join(homeDir, ".config", "opencode");
  const localShare = path.join(homeDir, ".local", "share", "opencode");
  const roaming = process.env.APPDATA ?? path.join(homeDir, "AppData", "Roaming");
  const local = process.env.LOCALAPPDATA ?? path.join(homeDir, "AppData", "Local");
  return {
    homeDir,
    configDir,
    serviceFile: path.join(configDir, "service.json"),
    authFile: path.join(localShare, "auth.json"),
    dataDir: localShare,
    databasePath: path.join(localShare, "opencode.db"),
    desktopConfigDir: path.join(roaming, "ai.opencode.desktop"),
    cliPath: findOpenCodeCli(roaming),
    desktopPath: findDesktopExecutable(local, homeDir),
  };
}

function findOpenCodeCli(roaming: string): string | null {
  const cliRoot = path.join(roaming, "ai.opencode.desktop", "cli");
  try {
    const versions = fs
      .readdirSync(cliRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => compareVersions(b, a));
    for (const version of versions) {
      const candidate = path.join(cliRoot, version, "opencode-cli.exe");
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    // ignore
  }
  const fallbacks = [
    path.join(roaming, "ai.opencode.desktop", "opencode-cli.exe"),
    path.join(roaming, "npm", "opencode.cmd"),
  ];
  return fallbacks.find((candidate) => fs.existsSync(candidate)) ?? null;
}

function findDesktopExecutable(local: string, home: string): string | null {
  const candidates = [
    path.join(local, "Programs", "opencode", "OpenCode.exe"),
    path.join(local, "Programs", "OpenCode", "OpenCode.exe"),
    path.join(local, "Programs", "@opencode-desktop", "OpenCode.exe"),
    path.join(local, "Programs", "ai.opencode.desktop", "OpenCode.exe"),
    path.join(home, "AppData", "Local", "Programs", "opencode", "OpenCode.exe"),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[^0-9]+/).filter(Boolean).map(Number);
  const pb = b.split(/[^0-9]+/).filter(Boolean).map(Number);
  const length = Math.max(pa.length, pb.length);
  for (let i = 0; i < length; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return a.localeCompare(b);
}

export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

export function fileSize(file: string): number {
  try {
    return fs.statSync(file).size;
  } catch {
    return 0;
  }
}
