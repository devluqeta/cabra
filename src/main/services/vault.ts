import type { AppDatabase } from "../lib/database";

export interface SecretCipher {
  isAvailable(): boolean;
  encrypt(value: string): Uint8Array;
  decrypt(value: Uint8Array): string;
  backend(): string;
}

export interface CredentialRecord {
  providerID: string;
  label: string;
  masked: string;
  source: "opencode" | "manual";
  updatedAt: string;
}

export class CredentialVault {
  constructor(
    private readonly db: AppDatabase,
    private readonly cipher: SecretCipher | null,
  ) {}

  isAvailable(): boolean {
    return Boolean(this.cipher?.isAvailable());
  }

  backend(): string {
    return this.cipher?.backend() ?? "indisponível";
  }

  set(providerID: string, secret: string, label: string, source: "opencode" | "manual"): CredentialRecord {
    if (!this.cipher || !this.cipher.isAvailable()) {
      throw new Error("A proteção de credenciais do sistema operacional não está disponível.");
    }
    const cleaned = secret.trim();
    if (cleaned.length < 8) throw new Error("A credencial informada é curta demais.");
    if (cleaned.length > 20_000) throw new Error("A credencial informada é grande demais.");
    const cipher = this.cipher.encrypt(cleaned);
    const masked = maskSecret(cleaned);
    this.db.upsertCredential(providerID, cipher, label.slice(0, 160) || providerID, masked, source);
    return {
      providerID,
      label: label.slice(0, 160) || providerID,
      masked,
      source,
      updatedAt: new Date().toISOString(),
    };
  }

  get(providerID: string): string | null {
    const row = this.db.getCredentialCipher(providerID);
    if (!row) return null;
    if (!this.cipher || !this.cipher.isAvailable()) return null;
    try {
      const value = this.cipher.decrypt(row.cipher);
      return value || null;
    } catch {
      return null;
    }
  }

  has(providerID: string): boolean {
    return this.db.getCredentialCipher(providerID) !== null;
  }

  metadata(providerID: string): CredentialRecord | null {
    const row = this.db.getCredentialCipher(providerID);
    if (!row) return null;
    return {
      providerID,
      label: row.label,
      masked: row.masked,
      source: row.source === "opencode" ? "opencode" : "manual",
      updatedAt: row.updatedAt,
    };
  }

  list(): CredentialRecord[] {
    return this.db.listCredentialMetadata().map((row) => ({
      providerID: row.provider_id,
      label: row.label,
      masked: row.masked,
      source: row.source === "opencode" ? "opencode" : "manual",
      updatedAt: row.updated_at,
    }));
  }

  remove(providerID: string): boolean {
    return this.db.deleteCredential(providerID);
  }
}

export function maskSecret(secret: string): string {
  if (!secret) return "—";
  if (secret.length <= 8) return `${secret.slice(0, 2)}${"•".repeat(Math.max(4, secret.length - 2))}`;
  if (secret.length <= 16) return `${secret.slice(0, 4)}${"•".repeat(6)}${secret.slice(-2)}`;
  return `${secret.slice(0, 6)}${"•".repeat(8)}${secret.slice(-4)}`;
}
