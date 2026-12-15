import { describe, expect, it } from "vitest";
import {
  bucketUsage,
  computePercent,
  computeRemaining,
  countdownParts,
  enumerateBuckets,
  formatCountdown,
  getPeriodRange,
  highestCrossedThreshold,
  makeQuotaLimit,
  nextQuotaReset,
  parseGoDuration,
  parseRetryAfter,
  quotaState,
  zonedStartOfDay,
  zonedTimeToUtc,
} from "../src/shared/quota";
import type { QuotaDraft } from "../src/shared/quota";

const NOW = new Date("2026-12-15T12:00:00.000Z");
const TZ = "America/Sao_Paulo";

function draft(overrides: Partial<QuotaDraft> = {}): QuotaDraft {
  return {
    key: "test:meter",
    providerID: "test",
    providerName: "Teste",
    label: "Medidor de teste",
    type: "RPD",
    unit: "requests",
    scope: "provider",
    reliability: "official",
    observedAt: NOW.toISOString(),
    source: "teste",
    ...overrides,
  };
}

describe("matemática de cota", () => {
  it("não inventa percentual quando o total é desconhecido", () => {
    expect(computePercent(10, undefined)).toBeUndefined();
    expect(computePercent(undefined, 100)).toBeUndefined();
    expect(computePercent(0, 0)).toBeUndefined();
    expect(computePercent(Number.NaN, 100)).toBeUndefined();
  });

  it("calcula percentual apenas com usado e limite reais", () => {
    expect(computePercent(0, 50)).toBe(0);
    expect(computePercent(25, 100)).toBe(25);
    expect(computePercent(100, 100)).toBe(100);
  });

  it("respeita o restante informado pela fonte antes de calcular", () => {
    expect(computeRemaining(100, 70, 12)).toBe(12);
    expect(computeRemaining(100, 70, undefined)).toBe(30);
    expect(computeRemaining(undefined, 70, undefined)).toBeUndefined();
    expect(computeRemaining(100, 130, undefined)).toBe(0);
  });

  it("deriva estado sem presumir disponibilidade", () => {
    expect(quotaState(undefined)).toBe("unknown");
    expect(quotaState(10)).toBe("healthy");
    expect(quotaState(70)).toBe("warning");
    expect(quotaState(90)).toBe("critical");
    expect(quotaState(100)).toBe("exhausted");
    expect(quotaState(0, true)).toBe("exhausted");
  });

  it("mantém janelas independentes sem combinar percentuais", () => {
    const requests = makeQuotaLimit(draft({ key: "rpm", type: "RPM", total: 20, used: 5 }));
    const tokens = makeQuotaLimit(draft({ key: "tpm", type: "TPM", unit: "tokens", total: 6000, used: 3000 }));
    expect(requests.percentUsed).toBe(25);
    expect(tokens.percentUsed).toBe(50);
    expect(requests.key).not.toBe(tokens.key);
    expect(requests.percentUsed).not.toBe(tokens.percentUsed);
  });

  it("preserva 100% usado com exhausted=false exatamente como a API informou", () => {
    const limit = makeQuotaLimit(
      draft({
        key: "shared",
        type: "SHARED",
        unit: "percent",
        total: 100,
        used: 100,
        exhausted: false,
      }),
    );
    expect(limit.percentUsed).toBe(100);
    expect(limit.percentRemaining).toBe(0);
    expect(limit.exhausted).toBe(false);
    expect(limit.state).toBe("exhausted");
  });

  it("não presume reset quando a fonte não informa", () => {
    const limit = makeQuotaLimit(draft({ total: 50, used: 0 }));
    expect(limit.resetAt).toBeUndefined();
    expect(limit.resetSource).toBe("unknown");
    expect(limit.state).toBe("healthy");
  });

  it("calcula o maior patamar cruzado sem alterar a ordem", () => {
    const thresholds = [50, 70, 80, 90, 95, 100];
    expect(highestCrossedThreshold(49.9, thresholds)).toBeNull();
    expect(highestCrossedThreshold(50, thresholds)).toBe(50);
    expect(highestCrossedThreshold(94, thresholds)).toBe(90);
    expect(highestCrossedThreshold(100, thresholds)).toBe(100);
    expect(highestCrossedThreshold(undefined, thresholds)).toBeNull();
    expect(highestCrossedThreshold(75, [80, 50, 70])).toBe(70);
  });
});

describe("períodos e fuso America/Sao_Paulo", () => {
  it("inicia o dia no fuso local, não em UTC", () => {
    const range = getPeriodRange("today", TZ, NOW);
    expect(range.from.toISOString()).toBe("2026-12-15T03:00:00.000Z");
    expect(range.to.toISOString()).toBe(NOW.toISOString());
    expect(range.granularity).toBe("hour");
  });

  it("inclui sete dias locais completos", () => {
    const range = getPeriodRange("7d", TZ, NOW);
    expect(range.from.toISOString()).toBe("2026-12-09T03:00:00.000Z");
    expect(range.granularity).toBe("day");
  });

  it("calcula meia-noite local de forma reversível", () => {
    const start = zonedStartOfDay(NOW, TZ);
    expect(start.toISOString()).toBe("2026-12-15T03:00:00.000Z");
    const rebuilt = zonedTimeToUtc(2026, 12, 15, 0, 0, 0, TZ);
    expect(rebuilt.toISOString()).toBe(start.toISOString());
  });

  it("enumera buckets diários no fuso local", () => {
    const range = getPeriodRange("7d", TZ, NOW);
    const buckets = enumerateBuckets(range.from, range.to, "day", TZ);
    expect(buckets).toHaveLength(7);
    expect(buckets[0].key).toBe("2026-12-09");
    expect(buckets[6].key).toBe("2026-12-15");
  });

  it("agrega uso no bucket correto sem duplicar", () => {
    const range = getPeriodRange("today", TZ, NOW);
    const buckets = enumerateBuckets(range.from, range.to, "hour", TZ);
    const first = buckets[0];
    const series = bucketUsage(
      [
        {
          at: first.start.getTime() + 5_000,
          usage: {
            requests: 1,
            inputTokens: 10,
            outputTokens: 5,
            reasoningTokens: 0,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            totalTokens: 15,
            costUsd: 0.001,
            lastUsedAt: first.start.toISOString(),
          },
        },
      ],
      buckets,
    );
    expect(series[0].requests).toBe(1);
    expect(series[0].totalTokens).toBe(15);
    expect(series.reduce((sum, point) => sum + point.requests, 0)).toBe(1);
  });

  it("não presume meia-noite para reset de cota; usa a regra informada", () => {
    const reset = nextQuotaReset("day", TZ, NOW);
    expect(reset.toISOString()).toBe("2026-12-16T03:00:00.000Z");
  });
});

describe("durations e contagens", () => {
  it("interpreta durações Go reais do Groq", () => {
    expect(parseGoDuration("2m59.56s")).toBe(179_560);
    expect(parseGoDuration("7.66s")).toBe(7_660);
    expect(parseGoDuration("1h2m3s")).toBe(3_723_000);
    expect(parseGoDuration("500ms")).toBe(500);
    expect(parseGoDuration("")).toBeUndefined();
    expect(parseGoDuration("desconhecido")).toBeUndefined();
  });

  it("interpreta retry-after em segundos e data absoluta", () => {
    expect(parseRetryAfter("120")).toBe(120_000);
    expect(parseRetryAfter("2026-12-15T12:01:00.000Z", NOW)).toBe(60_000);
    expect(parseRetryAfter(undefined)).toBeUndefined();
  });

  it("formata contagem regressiva sem inventar data", () => {
    expect(formatCountdown(undefined)).toBe("Não informado");
    expect(formatCountdown("2026-12-15T12:02:03.000Z", NOW)).toBe("2m 3s");
    expect(formatCountdown("2026-12-17T15:00:00.000Z", NOW)).toBe("2d 3h");
    expect(formatCountdown("2026-12-15T11:59:00.000Z", NOW)).toBe("Renovando…");
    expect(countdownParts("2026-12-15T12:00:01.000Z", NOW)).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 1,
      past: false,
    });
  });
});