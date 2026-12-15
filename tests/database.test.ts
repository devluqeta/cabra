import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppDatabase, type UsageRow } from "../src/main/lib/database";
import { makeQuotaLimit } from "../src/shared/quota";
import type { AlertRecord, QuotaLimit } from "../src/shared/types";

let dir: string;
let db: AppDatabase;

function usageRow(overrides: Partial<UsageRow> = {}): Omit<UsageRow, "imported_at"> {
  return {
    id: "msg_1",
    session_id: "ses_1",
    provider_id: "groq",
    model_id: "llama-3.3-70b",
    variant: null,
    input_tokens: 100,
    output_tokens: 50,
    reasoning_tokens: 10,
    cache_read_tokens: 5,
    cache_write_tokens: 2,
    total_tokens: 167,
    cost_usd: 0.01,
    created_at: "2026-12-15T10:00:00.000Z",
    completed_at: "2026-12-15T10:00:10.000Z",
    ...overrides,
  };
}

function alert(overrides: Partial<AlertRecord> = {}): AlertRecord {
  return {
    id: "alert_1",
    createdAt: "2026-12-15T10:00:00.000Z",
    kind: "quota.threshold",
    severity: "warning",
    title: "Cota em 70%",
    message: "O medidor cruzou 70%.",
    providerID: "openrouter",
    limitKey: "openrouter:free-models-daily",
    threshold: 70,
    occurrenceKey: "openrouter:free-models-daily:70",
    read: false,
    dismissed: false,
    nativeShown: false,
    ...overrides,
  };
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "occ-db-"));
  db = new AppDatabase(path.join(dir, "occ-test.db"));
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("SQLite local — migrações e agregados reais", () => {
  it("aplica migrações e cria índices essenciais", () => {
    expect(db.getMigrationCount()).toBeGreaterThanOrEqual(2);
    expect(db.getTableCount()).toBeGreaterThanOrEqual(10);
    expect(db.getLastMigration()).toContain("v");
    expect(db.filePath.endsWith("occ-test.db")).toBe(true);
  });

  it("faz upsert idempotente de uso e preserva a soma correta", () => {
    const first = db.upsertUsageEvents([usageRow()]);
    expect(first).toEqual({ inserted: 1, updated: 0 });

    const second = db.upsertUsageEvents([
      usageRow({ total_tokens: 200, cost_usd: 0.02 }),
      usageRow({
        id: "msg_2",
        session_id: "ses_2",
        provider_id: "tokenharbor",
        model_id: "deepseek-v4-flash",
        input_tokens: 10,
        output_tokens: 5,
        reasoning_tokens: 0,
        cache_read_tokens: 1,
        cache_write_tokens: 0,
        total_tokens: 16,
        cost_usd: 0.002,
        created_at: "2026-12-15T11:00:00.000Z",
      }),
    ]);
    expect(second).toEqual({ inserted: 1, updated: 1 });
    expect(db.getUsageCount()).toBe(2);

    const aggregate = db.getUsageAggregate(
      "2026-12-15T00:00:00.000Z",
      "2026-12-15T23:59:59.999Z",
    );
    expect(aggregate.requests).toBe(2);
    expect(aggregate.totalTokens).toBe(216);
    expect(aggregate.inputTokens).toBe(110);
    expect(aggregate.outputTokens).toBe(55);
    expect(aggregate.costUsd).toBeCloseTo(0.022, 8);
    expect(aggregate.lastUsedAt).toBe("2026-12-15T11:00:00.000Z");
  });

  it("agrega por provedor e por modelo sem misturar escopos", () => {
    db.upsertUsageEvents([
      usageRow(),
      usageRow({ id: "msg_2", provider_id: "tokenharbor", model_id: "deepseek-v4-flash", total_tokens: 16 }),
    ]);
    const byProvider = db.getUsageByProvider("2026-12-15T00:00:00.000Z", "2026-12-15T23:59:59.999Z");
    expect(byProvider).toHaveLength(2);
    expect(byProvider.find((row) => row.provider_id === "groq")?.total_tokens).toBe(167);
    expect(byProvider.find((row) => row.provider_id === "tokenharbor")?.requests).toBe(1);

    const byModel = db.getUsageByModel("2026-12-15T00:00:00.000Z", "2026-12-15T23:59:59.999Z");
    expect(byModel).toHaveLength(2);
    expect(byModel.find((row) => row.model_id === "deepseek-v4-flash")?.provider_id).toBe("tokenharbor");
  });

  it("filtra por provedor, modelo e sessão", () => {
    db.upsertUsageEvents([
      usageRow(),
      usageRow({ id: "msg_2", provider_id: "tokenharbor", model_id: "x", session_id: "ses_2" }),
    ]);
    expect(db.getUsageRows("2026-12-15T00:00:00.000Z", "2026-12-15T23:59:59.999Z", "groq")).toHaveLength(1);
    expect(db.getUsageRows("2026-12-15T00:00:00.000Z", "2026-12-15T23:59:59.999Z", undefined, "x")).toHaveLength(1);
    expect(db.getUsageRows("2026-12-15T00:00:00.000Z", "2026-12-15T23:59:59.999Z", undefined, undefined, "ses_2")).toHaveLength(1);
  });

  it("limpa apenas o histórico local e mantém outras tabelas", () => {
    db.upsertUsageEvents([usageRow()]);
    db.setSettingRow("marker", { keep: true });
    db.clearUsage();
    expect(db.getUsageCount()).toBe(0);
    expect(db.getSettingRow("marker", null)).toEqual({ keep: true });
  });
});

describe("alertas — deduplicação e leitura", () => {
  it("ignora ocorrências duplicadas pela chave", () => {
    expect(db.insertAlert(alert())).not.toBeNull();
    expect(db.insertAlert(alert({ id: "alert_2" }))).toBeNull();
    expect(db.listAlerts()).toHaveLength(1);
    expect(db.unreadAlertCount()).toBe(1);
  });

  it("marca lidos individualmente e em lote", () => {
    db.insertAlert(alert());
    db.insertAlert(alert({ id: "alert_2", occurrenceKey: "other", createdAt: "2026-12-15T10:05:00.000Z" }));
    db.markAlertsRead(["alert_1"]);
    expect(db.unreadAlertCount()).toBe(1);
    db.markAlertsRead();
    expect(db.unreadAlertCount()).toBe(0);
    expect(db.listAlerts().every((item) => item.read)).toBe(true);
    db.clearAlerts();
    expect(db.listAlerts()).toEqual([]);
  });
});

describe("snapshots de cota e cabeçalhos", () => {
  it("persiste e recupera snapshots de cota", () => {
    const limits: QuotaLimit[] = [
      makeQuotaLimit({
        key: "k",
        providerID: "openrouter",
        providerName: "OpenRouter",
        label: "Cota",
        type: "RPD",
        unit: "requests",
        scope: "shared",
        total: 50,
        used: 10,
        reliability: "official",
        observedAt: "2026-12-15T10:00:00.000Z",
        source: "teste",
      }),
    ];
    db.saveQuotaSnapshot({
      providerID: "openrouter",
      limits,
      accountFacts: [],
      freeModelIDs: [],
      reliability: "official",
      notes: ["nota"],
      observedAt: "2026-12-15T10:00:00.000Z",
    });
    const snapshots = db.loadQuotaSnapshots();
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].limits[0].percentUsed).toBe(20);
    expect(snapshots[0].notes).toEqual(["nota"]);
  });

  it("lista cabeçalhos por provedor e remove antigos", () => {
    db.insertHeaderEvent({
      at: "2026-12-15T10:00:00.000Z",
      providerID: "groq",
      modelID: "llama",
      status: 200,
      headers: { "x-ratelimit-limit-requests": "20" },
      kind: "chat",
    });
    db.insertHeaderEvent({
      at: "2026-12-15T11:00:00.000Z",
      providerID: "groq",
      status: 429,
      headers: {},
      kind: "chat",
    });
    expect(db.getHeaderEventCount()).toBe(2);
    const events = db.listHeaderEvents("groq", "2026-12-15T00:00:00.000Z");
    expect(events).toHaveLength(2);
    expect(events[0].status).toBe(429);
    expect(events[1].model_id).toBe("llama");
    expect(db.deleteHeaderEventsBefore("2026-12-15T10:30:00.000Z")).toBe(1);
    expect(db.getHeaderEventCount()).toBe(1);
  });
});