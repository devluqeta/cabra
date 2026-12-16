import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppDatabase } from "../src/main/lib/database";
import { AlertService, type AlertServiceDeps } from "../src/main/services/alerts";
import { SettingsService } from "../src/main/services/settings";
import { makeQuotaLimit, type QuotaDraft } from "../src/shared/quota";
import type { ActivityEvent, AlertRecord, AppSettings } from "../src/shared/types";

class FakeSettingsDb {
  rows = new Map<string, unknown>();
  getSettingRow<T>(key: string, fallback: T): T {
    return this.rows.has(key) ? (this.rows.get(key) as T) : fallback;
  }
  setSettingRow(key: string, value: unknown): void {
    this.rows.set(key, structuredClone(value));
  }
}

const NOW = new Date("2026-12-15T12:00:00.000Z");

function draft(overrides: Partial<QuotaDraft> = {}): QuotaDraft {
  return {
    key: "openrouter:free-models-daily",
    providerID: "openrouter",
    providerName: "OpenRouter",
    label: "Modelos gratuitos por dia",
    type: "RPD",
    unit: "requests",
    scope: "shared",
    total: 100,
    reliability: "official",
    observedAt: NOW.toISOString(),
    source: "teste",
    ...overrides,
  };
}

let dir: string;
let db: AppDatabase;
let settingsService: SettingsService;
let events: ActivityEvent[];
let alerts: AlertRecord[];
let native: ReturnType<typeof vi.fn>;

function createService(overrides: Partial<AppSettings["alerts"]> = {}) {
  settingsService.update({ alerts: overrides });
  const deps: AlertServiceDeps = {
    db,
    settings: settingsService,
    logger: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined } as never,
    recordActivity: (event) => events.push(event),
    onAlert: (alert) => alerts.push(alert),
    sendNative: native as unknown as (alert: AlertRecord) => boolean,
    getProviderName: (providerID) => (providerID === "openrouter" ? "OpenRouter" : providerID),
  };
  return new AlertService(deps);
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "occ-alerts-"));
  db = new AppDatabase(path.join(dir, "alerts.db"));
  settingsService = new SettingsService(new FakeSettingsDb() as never);
  events = [];
  alerts = [];
  native = vi.fn(() => true);
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("AlertService — patamares reais e deduplicação", () => {
  it("dispara no patamar mais alto cruzado", () => {
    const service = createService();
    const inserted = service.evaluate([makeQuotaLimit(draft({ used: 82 }))], NOW);
    expect(inserted).toHaveLength(1);
    expect(inserted[0].threshold).toBe(80);
    expect(inserted[0].severity).toBe("warning");
    expect(inserted[0].kind).toBe("quota.threshold");
    expect(alerts).toHaveLength(1);
    expect(events[0].kind).toBe("quota.alert");
  });

  it("marca esgotada quando a fonte informa exhausted", () => {
    const service = createService();
    const inserted = service.evaluate([makeQuotaLimit(draft({ used: 40, exhausted: true }))], NOW);
    expect(inserted[0].kind).toBe("quota.exhausted");
    expect(inserted[0].severity).toBe("error");
    expect(inserted[0].threshold).toBe(100);
  });

  it("preserva 100% usado com exhausted=false sem afirmar esgotamento", () => {
    const service = createService();
    const inserted = service.evaluate([makeQuotaLimit(draft({ total: 100, used: 100, exhausted: false }))], NOW);
    expect(inserted[0].kind).toBe("quota.threshold");
    expect(inserted[0].message).toContain("não marcou a cota como esgotada");
  });

  it("não gera alerta quando não há percentual nem esgotamento", () => {
    const service = createService();
    const inserted = service.evaluate([makeQuotaLimit(draft({ used: undefined }))], NOW);
    expect(inserted).toEqual([]);
    expect(db.listAlerts()).toEqual([]);
  });

  it("deduplica a mesma ocorrência e cria nova ao mudar o período", () => {
    const service = createService();
    const first = service.evaluate([makeQuotaLimit(draft({ used: 85, resetAt: "2026-12-16T03:00:00.000Z" }))], NOW);
    const duplicate = service.evaluate([makeQuotaLimit(draft({ used: 86, resetAt: "2026-12-16T03:00:00.000Z" }))], NOW);
    expect(first).toHaveLength(1);
    expect(duplicate).toEqual([]);
    const next = service.evaluate([makeQuotaLimit(draft({ used: 85, resetAt: "2026-12-17T03:00:00.000Z" }))], NOW);
    expect(next).toHaveLength(1);
    expect(db.listAlerts()).toHaveLength(2);
  });

  it("respeita a desativação de alertas e notificações nativas", () => {
    const service = createService({ enabled: false });
    expect(service.evaluate([makeQuotaLimit(draft({ used: 95 }))], NOW)).toEqual([]);
    expect(native).not.toHaveBeenCalled();

    const enabledWithoutNative = createService({ enabled: true, native: false });
    const inserted = enabledWithoutNative.evaluate([makeQuotaLimit(draft({ used: 95 }))], NOW);
    expect(inserted).toHaveLength(1);
    expect(inserted[0].nativeShown).toBe(false);
    expect(native).not.toHaveBeenCalled();
  });

  it("marca nativeShown quando a notificação do Windows é exibida", () => {
    const service = createService({ enabled: true, native: true });
    const inserted = service.evaluate([makeQuotaLimit(draft({ used: 96 }))], NOW);
    expect(native).toHaveBeenCalledTimes(1);
    expect(inserted[0].nativeShown).toBe(true);
    expect(db.listAlerts()[0].nativeShown).toBe(true);
    expect(db.unreadAlertCount()).toBe(1);
  });

  it("deduplica alertas de sistema pela chave de ocorrência", () => {
    const service = createService();
    const first = service.providerDisconnected("OpenRouter", "openrouter", "sem resposta");
    const second = service.providerDisconnected("OpenRouter", "openrouter", "sem resposta");
    expect(first).not.toBeNull();
    expect(second).toBeNull();
  });

  it("uma desconexão contínua gera um alerta e a reconexão gera um sucesso", () => {
    const service = createService();
    const disconnected = service.providerDisconnected("OpenCode Desktop", "opencode", "stream caiu");
    expect(disconnected?.severity).toBe("warning");
    expect(service.providerDisconnected("OpenCode Desktop", "opencode", "stream caiu")).toBeNull();
    const reconnected = service.providerReconnected("OpenCode Desktop", "opencode", "stream voltou");
    expect(reconnected?.severity).toBe("success");
    expect(reconnected?.kind).toBe("provider.reconnected");
    expect(service.providerReconnected("OpenCode Desktop", "opencode", "stream voltou")).toBeNull();
    const nextDrop = service.providerDisconnected("OpenCode Desktop", "opencode", "stream caiu de novo");
    expect(nextDrop).not.toBeNull();
    expect(nextDrop?.occurrenceKey).toContain("gen:1");
    expect(db.listAlerts()).toHaveLength(3);
  });

  it("uma falha de sincronização persistente não vira um alerta por hora", () => {
    const service = createService();
    const first = service.syncFailed("usage", "openCode indisponível");
    expect(first).not.toBeNull();
    expect(service.syncFailed("usage", "openCode indisponível")).toBeNull();
    expect(service.syncFailed("quotas", "openCode indisponível")).not.toBeNull();
  });
});