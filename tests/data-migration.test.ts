import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrateLegacyUserData } from "../src/main/lib/data-migration";

describe("Migração de identidade (Control Center → Cabra)", () => {
  let dir: string;
  let legacy: string;
  let current: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "occ-migrate-"));
    legacy = path.join(dir, "opencode-control-center");
    current = path.join(dir, "Cabra");
    fs.mkdirSync(legacy, { recursive: true });
    fs.mkdirSync(path.join(legacy, "logs"), { recursive: true });
    fs.writeFileSync(path.join(legacy, "occ.db"), "banco-e-credenciais-cifradas");
    fs.writeFileSync(path.join(legacy, "occ.db-wal"), "wal");
    fs.writeFileSync(path.join(legacy, "logs", "occ-2026.log"), "log");
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("copia banco, WAL e logs para o novo diretório", () => {
    const result = migrateLegacyUserData(legacy, current);
    expect(result.migrated).toBe(true);
    expect(fs.readFileSync(path.join(current, "occ.db"), "utf8")).toBe("banco-e-credenciais-cifradas");
    expect(fs.existsSync(path.join(current, "occ.db-wal"))).toBe(true);
    expect(fs.existsSync(path.join(current, "logs", "occ-2026.log"))).toBe(true);
    expect(fs.existsSync(path.join(current, "MIGRATED-FROM-OPENCODE-CONTROL-CENTER.txt"))).toBe(true);
  });

  it("preserva o perfil antigo intacto (nunca apaga a origem)", () => {
    migrateLegacyUserData(legacy, current);
    expect(fs.existsSync(path.join(legacy, "occ.db"))).toBe(true);
    expect(fs.readFileSync(path.join(legacy, "occ.db"), "utf8")).toBe("banco-e-credenciais-cifradas");
  });

  it("não sobrescreve um perfil novo já existente", () => {
    fs.mkdirSync(current, { recursive: true });
    fs.writeFileSync(path.join(current, "occ.db"), "perfil-novo");
    const result = migrateLegacyUserData(legacy, current);
    expect(result.migrated).toBe(false);
    expect(result.reason).toBe("already-migrated");
    expect(fs.readFileSync(path.join(current, "occ.db"), "utf8")).toBe("perfil-novo");
  });

  it("é inerte quando o diretório é o mesmo", () => {
    const result = migrateLegacyUserData(legacy, legacy);
    expect(result.migrated).toBe(false);
    expect(result.reason).toBe("same-directory");
  });

  it("é inerte quando não há banco legado", () => {
    fs.rmSync(path.join(legacy, "occ.db"));
    const result = migrateLegacyUserData(legacy, current);
    expect(result.migrated).toBe(false);
    expect(result.reason).toBe("no-legacy-database");
  });
});
