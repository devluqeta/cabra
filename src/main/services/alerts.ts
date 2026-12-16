import crypto from "node:crypto";
import type { ActivityEvent, AlertRecord, QuotaLimit } from "../../shared/types";
import { formatNumber, formatPercent, highestCrossedThreshold } from "../../shared/quota";
import type { AppDatabase } from "../lib/database";
import type { Logger } from "../lib/logger";
import type { SettingsService } from "./settings";

export interface AlertServiceDeps {
  db: AppDatabase;
  settings: SettingsService;
  logger: Logger;
  recordActivity: (event: ActivityEvent) => void;
  onAlert: (alert: AlertRecord) => void;
  sendNative: (alert: AlertRecord) => boolean;
  getProviderName: (providerID: string) => string;
}

export class AlertService {
  private readonly disconnectGenerations = new Map<string, number>();
  private readonly disconnectedProviders = new Set<string>();

  constructor(private readonly deps: AlertServiceDeps) {}

  evaluate(limits: QuotaLimit[], now = new Date()): AlertRecord[] {
    const settings = this.deps.settings.get();
    if (!settings.alerts.enabled) return [];
    const inserted: AlertRecord[] = [];
    const seen = new Set<string>();
    for (const limit of limits) {
      if (seen.has(limit.key)) continue;
      seen.add(limit.key);
      const alert = this.evaluateLimit(limit, settings.alerts.thresholds, now);
      if (alert) inserted.push(alert);
    }
    return inserted;
  }

  private evaluateLimit(limit: QuotaLimit, thresholds: number[], now: Date): AlertRecord | null {
    const isRateMeter = ["RPM", "RPH", "TPM", "ITPM", "OTPM"].includes(limit.type);
    const periodKey = isRateMeter ? `hour:${new Date(now).toISOString().slice(0, 13)}` : limit.resetAt ? `reset:${limit.resetAt}` : limit.periodStart ? `start:${limit.periodStart}` : "static";
    const crossed = highestCrossedThreshold(limit.percentUsed, thresholds);
    const exhausted = limit.exhausted === true;
    if (!exhausted && crossed === null) return null;
    const threshold = exhausted ? 100 : (crossed ?? 100);
    const occurrenceKey = `quota|${limit.providerID}|${limit.key}|${threshold}|${periodKey}`;
    const providerName = limit.providerName || this.deps.getProviderName(limit.providerID);
    const title =
      exhausted && threshold >= 100
        ? `${providerName}: cota esgotada`
        : threshold >= 100
          ? `${providerName}: cota em 100%`
          : `${providerName}: ${formatPercent(limit.percentUsed ?? threshold, 0)} da cota`;
    const amount =
      limit.total !== undefined && limit.used !== undefined
        ? `${formatNumber(limit.used, 2)} de ${formatNumber(limit.total, 2)}`
        : limit.percentUsed !== undefined
          ? formatPercent(limit.percentUsed, 1)
          : "limite atingido";
    const resetText = limit.resetAt ? ` Reset previsto: ${new Date(limit.resetAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}.` : " Horário de reset não informado.";
    const message = `${limit.label}: ${amount}.${exhausted === false && threshold >= 100 ? " O provedor não marcou a cota como esgotada; o valor é exibido exatamente como informado." : ""}${resetText}`;
    const severity: AlertRecord["severity"] = exhausted || threshold >= 95 ? "error" : threshold >= 80 ? "warning" : "info";
    const alert: AlertRecord = {
      id: `alr_${crypto.randomUUID()}`,
      createdAt: now.toISOString(),
      kind: exhausted ? "quota.exhausted" : "quota.threshold",
      severity,
      title,
      message,
      providerID: limit.providerID,
      modelID: limit.modelID,
      limitKey: limit.key,
      threshold,
      occurrenceKey,
      read: false,
      dismissed: false,
      nativeShown: false,
    };
    const inserted = this.deps.db.insertAlert(alert);
    if (!inserted) return null;
    let nativeShown = false;
    const settings = this.deps.settings.get();
    if (settings.alerts.native) {
      try {
        nativeShown = this.deps.sendNative(inserted);
      } catch (error) {
        this.deps.logger.warn("Falha ao mostrar notificação nativa", { error: error instanceof Error ? error.message : String(error) });
      }
    }
    if (nativeShown) {
      this.deps.db.markAlertNativeShown(inserted.id);
      inserted.nativeShown = true;
    }
    this.deps.recordActivity({
      id: `act_${crypto.randomUUID()}`,
      at: now.toISOString(),
      kind: "quota.alert",
      severity,
      title: inserted.title,
      detail: inserted.message,
      providerID: limit.providerID,
      modelID: limit.modelID,
      source: "system",
      metadata: { threshold, limitKey: limit.key, nativeShown },
    });
    this.deps.onAlert(inserted);
    return inserted;
  }

  providerDisconnected(providerName: string, providerID: string, message: string): AlertRecord | null {
    const settings = this.deps.settings.get();
    if (!settings.alerts.enabled || !settings.alerts.providerDisconnect) return null;
    // A steady disconnected state must never create one alert per hour. The
    // transition is recorded once; a new occurrence requires a real reconnect.
    if (this.disconnectedProviders.has(providerID)) return null;
    const now = new Date();
    const generation = this.disconnectGenerations.get(providerID) ?? 0;
    const alert: AlertRecord = {
      id: `alr_${crypto.randomUUID()}`,
      createdAt: now.toISOString(),
      kind: "provider.disconnected",
      severity: "warning",
      title: `${providerName}: conexão interrompida`,
      message,
      providerID,
      occurrenceKey: `provider|${providerID}|disconnected|gen:${generation}`,
      read: false,
      dismissed: false,
      nativeShown: false,
    };
    const inserted = this.insertSimple(alert);
    if (inserted) this.disconnectedProviders.add(providerID);
    return inserted;
  }

  providerReconnected(providerName: string, providerID: string, message: string): AlertRecord | null {
    if (!this.disconnectedProviders.delete(providerID)) return null;
    const generation = (this.disconnectGenerations.get(providerID) ?? 0) + 1;
    this.disconnectGenerations.set(providerID, generation);
    const settings = this.deps.settings.get();
    if (!settings.alerts.enabled) return null;
    const now = new Date();
    const alert: AlertRecord = {
      id: `alr_${crypto.randomUUID()}`,
      createdAt: now.toISOString(),
      kind: "provider.reconnected",
      severity: "success",
      title: `${providerName}: conexão restabelecida`,
      message,
      providerID,
      occurrenceKey: `provider|${providerID}|reconnected|gen:${generation - 1}`,
      read: false,
      dismissed: false,
      nativeShown: false,
    };
    return this.insertSimple(alert);
  }

  credentialInvalid(providerName: string, providerID: string, message: string): AlertRecord | null {
    const settings = this.deps.settings.get();
    if (!settings.alerts.enabled) return null;
    const now = new Date();
    const alert: AlertRecord = {
      id: `alr_${crypto.randomUUID()}`,
      createdAt: now.toISOString(),
      kind: "credential.invalid",
      severity: "error",
      title: `${providerName}: credencial recusada`,
      message,
      providerID,
      occurrenceKey: `credential|${providerID}|invalid|${now.toISOString().slice(0, 10)}`,
      read: false,
      dismissed: false,
      nativeShown: false,
    };
    return this.insertSimple(alert);
  }

  syncFailed(scope: string, message: string): AlertRecord | null {
    const settings = this.deps.settings.get();
    if (!settings.alerts.enabled || !settings.alerts.syncFailure) return null;
    const now = new Date();
    const alert: AlertRecord = {
      id: `alr_${crypto.randomUUID()}`,
      createdAt: now.toISOString(),
      kind: "sync.failed",
      severity: "error",
      title: "Sincronização com falha",
      message,
      occurrenceKey: `sync|${scope}|${now.toISOString().slice(0, 10)}`,
      read: false,
      dismissed: false,
      nativeShown: false,
    };
    return this.insertSimple(alert);
  }

  private insertSimple(alert: AlertRecord): AlertRecord | null {
    const inserted = this.deps.db.insertAlert(alert);
    if (!inserted) return null;
    const settings = this.deps.settings.get();
    if (settings.alerts.native) {
      try {
        if (this.deps.sendNative(inserted)) {
          this.deps.db.markAlertNativeShown(inserted.id);
          inserted.nativeShown = true;
        }
      } catch {
        // ignore
      }
    }
    this.deps.recordActivity({
      id: `act_${crypto.randomUUID()}`,
      at: inserted.createdAt,
      kind:
        inserted.kind === "sync.failed"
          ? "sync"
          : inserted.kind.startsWith("provider.")
            ? "connection"
            : "quota.alert",
      severity: inserted.severity,
      title: inserted.title,
      detail: inserted.message,
      providerID: inserted.providerID,
      source: "system",
    });
    this.deps.onAlert(inserted);
    return inserted;
  }

  list(): AlertRecord[] {
    return this.deps.db.listAlerts(300);
  }

  unread(): number {
    return this.deps.db.unreadAlertCount();
  }

  markRead(ids?: string[]): void {
    this.deps.db.markAlertsRead(ids);
  }

  clear(): void {
    this.deps.db.clearAlerts();
  }
}
