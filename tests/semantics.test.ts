import { describe, expect, it } from "vitest";
import {
  AGENT_STATE_META,
  ALERT_CATEGORY_META,
  PROVIDER_CONNECTION_META,
  QUOTA_STATE_META,
  RELIABILITY_TONE,
  alertSource,
  alertSourcePath,
  connectionView,
  eventStreamView,
  providerConnectionTone,
  quotaStateTone,
} from "../src/shared/semantics";
import { toastKey } from "../src/renderer/store/ui";
import type { ConnectionStatus } from "../src/shared/types";

function status(overrides: Partial<ConnectionStatus>): Pick<ConnectionStatus, "state" | "lastError"> {
  return { state: "disconnected", lastError: null, ...overrides };
}

describe("semântica de conexão — a mesma leitura para todas as telas", () => {
  it("nunca usa sucesso/verde para desconectado ou erro", () => {
    expect(connectionView(status({ state: "disconnected" }))).toMatchObject({ key: "disconnected", tone: "danger" });
    expect(connectionView(status({ state: "error", lastError: "falha" }))).toMatchObject({ key: "error", tone: "danger" });
    expect(connectionView(null).tone).toBe("neutral");
  });

  it("marca conectado como sucesso, conectando como atenção e pausa como neutro", () => {
    expect(connectionView(status({ state: "connected" }))).toMatchObject({ key: "connected", tone: "success", pulse: true });
    expect(connectionView(status({ state: "connecting" }))).toMatchObject({ key: "connecting", tone: "warning", pulse: true });
    expect(connectionView(status({ state: "connected" }), true)).toMatchObject({ key: "paused", tone: "neutral", pulse: false });
  });

  it("propaga a mensagem real de erro sem inventar diagnóstico", () => {
    expect(connectionView(status({ state: "error", lastError: "porta fechada" })).detail).toBe("porta fechada");
  });

  it("distingue os estados do stream SSE", () => {
    expect(eventStreamView("connected")).toMatchObject({ tone: "success" });
    expect(eventStreamView("reconnecting")).toMatchObject({ tone: "warning" });
    expect(eventStreamView("disconnected")).toMatchObject({ tone: "danger" });
    expect(eventStreamView("disabled")).toMatchObject({ tone: "neutral" });
    expect(eventStreamView(undefined)).toMatchObject({ key: "unknown", tone: "neutral" });
  });
});

describe("semântica de provedores, cotas e agentes", () => {
  it("mapeia conexões de provedor sem vermelho para saudável", () => {
    expect(providerConnectionTone("connected")).toBe("success");
    expect(providerConnectionTone("observed")).toBe("info");
    expect(providerConnectionTone("detected")).toBe("neutral");
    expect(providerConnectionTone("error")).toBe("danger");
    expect(providerConnectionTone("disabled")).toBe("neutral");
    for (const meta of Object.values(PROVIDER_CONNECTION_META)) {
      expect(meta.label.length).toBeGreaterThan(0);
    }
  });

  it("mapeia cotas: saudável verde, atenção âmbar, crítica vermelha, desconhecida cinza", () => {
    expect(quotaStateTone("healthy")).toBe("success");
    expect(quotaStateTone("warning")).toBe("warning");
    expect(quotaStateTone("critical")).toBe("danger");
    expect(quotaStateTone("exhausted")).toBe("danger");
    expect(quotaStateTone("unknown")).toBe("neutral");
    expect(QUOTA_STATE_META.healthy.label).toBe("Saudável");
  });

  it("confiabilidade não usa vermelho para dado oficial", () => {
    expect(RELIABILITY_TONE.official).toBe("success");
    expect(RELIABILITY_TONE.estimated).toBe("warning");
    expect(RELIABILITY_TONE.unavailable).toBe("neutral");
  });

  it("estados de agente têm rótulo e tom semântico", () => {
    expect(AGENT_STATE_META.working.tone).toBe("success");
    expect(AGENT_STATE_META.waiting.tone).toBe("warning");
    expect(AGENT_STATE_META.failed.tone).toBe("danger");
    expect(AGENT_STATE_META.idle.tone).toBe("neutral");
  });
});

describe("categorias e navegação de alertas", () => {
  it("expõe as quatro categorias com tons distintos", () => {
    expect(ALERT_CATEGORY_META.success.tone).toBe("success");
    expect(ALERT_CATEGORY_META.info.tone).toBe("info");
    expect(ALERT_CATEGORY_META.warning.tone).toBe("warning");
    expect(ALERT_CATEGORY_META.error.tone).toBe("danger");
  });

  it("mapeia a origem pelo tipo real do alerta", () => {
    expect(alertSource("quota.threshold")).toBe("quota");
    expect(alertSource("provider.disconnected")).toBe("provider");
    expect(alertSource("credential.invalid")).toBe("credential");
    expect(alertSource("sync.failed")).toBe("sync");
    expect(alertSource("plugin.needed")).toBe("plugin");
  });

  it("navega para a tela de origem somente quando ela existe", () => {
    expect(alertSourcePath({ kind: "quota.threshold", providerID: "openrouter", modelID: null })).toBe(
      "/providers/openrouter#quotas",
    );
    expect(alertSourcePath({ kind: "quota.threshold", providerID: null, modelID: null })).toBe("/quotas");
    expect(alertSourcePath({ kind: "provider.disconnected", providerID: "openrouter", modelID: null })).toBe(
      "/providers/openrouter",
    );
    expect(alertSourcePath({ kind: "model.unavailable", providerID: "openrouter", modelID: "gpt" })).toBe(
      "/models/openrouter/gpt",
    );
    expect(alertSourcePath({ kind: "sync.failed", providerID: null, modelID: null })).toBe("/diagnostics");
    expect(alertSourcePath({ kind: "plugin.needed", providerID: null, modelID: null })).toBe("/settings");
  });
});

describe("chave de deduplicação de toasts", () => {
  it("usa a chave explícita e cai para categoria + título + mensagem", () => {
    expect(toastKey({ kind: "error", title: "Falha", dedupKey: "provider|opencode|disconnected|gen:1" })).toBe(
      "provider|opencode|disconnected|gen:1",
    );
    expect(toastKey({ kind: "success", title: "Conectado", message: "ok" })).toBe("success|Conectado|ok");
  });
});
