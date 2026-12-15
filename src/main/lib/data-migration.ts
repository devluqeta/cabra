import fs from "node:fs";
import path from "node:path";

export interface MigrationResult {
  /** true quando arquivos foram efetivamente copiados. */
  migrated: boolean;
  /** Motivo legível (para log/diagnóstico). */
  reason: string;
}

const DB_FILES = ["occ.db", "occ.db-wal", "occ.db-shm"];

/**
 * Migração de identidade, transacional e conservadora.
 *
 * Copia o banco local e os logs do diretório antigo (`opencode-control-center`)
 * para o diretório atual do produto. Nunca apaga nem altera a origem: se algo
 * falhar, o perfil anterior continua íntegro e utilizável. Credenciais vivem no
 * mesmo `occ.db` (blobs cifrados com DPAPI), então acompanham a cópia.
 */
export function migrateLegacyUserData(legacyDir: string, currentDir: string): MigrationResult {
  const from = path.resolve(legacyDir);
  const to = path.resolve(currentDir);
  if (from === to) return { migrated: false, reason: "same-directory" };
  const legacyDb = path.join(from, "occ.db");
  if (!fs.existsSync(legacyDb)) return { migrated: false, reason: "no-legacy-database" };
  if (fs.existsSync(path.join(to, "occ.db"))) return { migrated: false, reason: "already-migrated" };

  fs.mkdirSync(to, { recursive: true });
  for (const name of DB_FILES) {
    const source = path.join(from, name);
    if (fs.existsSync(source)) fs.copyFileSync(source, path.join(to, name));
  }
  const legacyLogs = path.join(from, "logs");
  if (fs.existsSync(legacyLogs)) {
    fs.cpSync(legacyLogs, path.join(to, "logs"), { recursive: true });
  }
  fs.writeFileSync(
    path.join(to, "MIGRATED-FROM-OPENCODE-CONTROL-CENTER.txt"),
    `Dados migrados de ${from} em ${new Date().toISOString()}. O perfil original foi preservado.\n`,
    "utf8",
  );
  return { migrated: true, reason: "copied" };
}
