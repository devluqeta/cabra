import { useState } from "react";
import { FlaskConical, Pencil, Plug, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ReliabilityBadge } from "@/components/common/status";
import { useAsyncAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { LIMIT_TYPE_LABEL, TIMEZONE, formatDateTime } from "@/lib/format";
import { useUiStore } from "@/store/ui";
import type { GenericAdapterConfig, GenericAdapterInput, LimitScope, LimitType, LimitUnit, ProviderDetail } from "@shared/types";

type ResetRule = GenericAdapterConfig["resetRule"];

const TYPES: LimitType[] = ["RPM", "RPH", "RPD", "TPM", "TPD", "ITPM", "OTPM", "ASH", "ASD", "WEEKLY", "MONTHLY", "CREDITS", "PLAN", "SHARED", "CUSTOM"];
const UNITS: LimitUnit[] = ["requests", "tokens", "usd", "percent", "count"];
const SCOPES: LimitScope[] = ["account", "provider", "model", "shared", "project"];

interface FormState {
  enabled: boolean;
  endpoint: string;
  method: "GET" | "POST";
  authType: "bearer" | "header" | "none";
  authHeader: string;
  key: string;
  body: string;
  headersText: string;
  limitType: LimitType;
  unit: LimitUnit;
  scope: LimitScope;
  label: string;
  usedPath: string;
  totalPath: string;
  remainingPath: string;
  resetAtPath: string;
  periodEndPath: string;
  periodStartPath: string;
  accountLabelPath: string;
  resetRule: ResetRule;
  resetTimezone: string;
  refreshMs: number;
  shared: boolean;
  officialPanelURL: string;
  reliability: "official" | "header" | "manual";
}

const DEFAULT_FORM: FormState = {
  enabled: true,
  endpoint: "",
  method: "GET",
  authType: "bearer",
  authHeader: "",
  key: "",
  body: "",
  headersText: "",
  limitType: "RPD",
  unit: "requests",
  scope: "provider",
  label: "Cota personalizada",
  usedPath: "",
  totalPath: "",
  remainingPath: "",
  resetAtPath: "",
  periodEndPath: "",
  periodStartPath: "",
  accountLabelPath: "",
  resetRule: "api",
  resetTimezone: TIMEZONE,
  refreshMs: 60_000,
  shared: false,
  officialPanelURL: "",
  reliability: "manual",
};

function fromConfig(config: GenericAdapterConfig | undefined): FormState {
  if (!config) return { ...DEFAULT_FORM };
  const headersText = Object.entries(config.headers ?? {})
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
  return {
    enabled: config.enabled,
    endpoint: config.endpoint,
    method: config.method,
    authType: config.authType,
    authHeader: config.authHeader ?? "",
    key: "",
    body: config.body ?? "",
    headersText,
    limitType: config.limitType,
    unit: config.unit,
    scope: config.scope,
    label: config.label,
    usedPath: config.paths.used,
    totalPath: config.paths.total ?? "",
    remainingPath: config.paths.remaining ?? "",
    resetAtPath: config.paths.resetAt ?? "",
    periodEndPath: config.paths.periodEnd ?? "",
    periodStartPath: config.paths.periodStart ?? "",
    accountLabelPath: config.paths.accountLabel ?? "",
    resetRule: config.resetRule,
    resetTimezone: config.resetTimezone,
    refreshMs: config.refreshMs,
    shared: config.shared,
    officialPanelURL: config.officialPanelURL ?? "",
    reliability: config.reliability,
  };
}

function parseHeaders(text: string): Record<string, string> | undefined {
  const headers: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const index = line.indexOf(":");
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim();
    if (!key || !value) continue;
    headers[key] = value;
  }
  return Object.keys(headers).length ? headers : undefined;
}

export function GenericAdapterCard({ provider }: { provider: ProviderDetail }) {
  const { run, pendingKey } = useAsyncAction();
  const pushToast = useUiStore((state) => state.pushToast);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [testMessage, setTestMessage] = useState<{ ok: boolean; message: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const config = provider.genericConfig;

  function openForm() {
    setForm(fromConfig(config));
    setTestMessage(null);
    setOpen(true);
  }

  function buildInput(): GenericAdapterInput | null {
    if (!form.endpoint.trim()) {
      pushToast({ kind: "error", title: "Endpoint obrigatório", message: "Informe a URL do endpoint de cota." });
      return null;
    }
    if (!form.usedPath.trim()) {
      pushToast({ kind: "error", title: "Caminho de uso obrigatório", message: "Informe o caminho JSON que contém o valor usado." });
      return null;
    }
    return {
      id: config?.id,
      providerID: provider.id,
      providerName: provider.name,
      enabled: form.enabled,
      endpoint: form.endpoint.trim(),
      method: form.method,
      authType: form.authType,
      authHeader: form.authType === "header" ? form.authHeader.trim() || undefined : undefined,
      headers: parseHeaders(form.headersText),
      body: form.method === "POST" ? form.body.trim() || undefined : undefined,
      limitType: form.limitType,
      unit: form.unit,
      scope: form.scope,
      label: form.label.trim() || "Cota personalizada",
      paths: {
        used: form.usedPath.trim(),
        total: form.totalPath.trim() || undefined,
        remaining: form.remainingPath.trim() || undefined,
        resetAt: form.resetAtPath.trim() || undefined,
        periodStart: form.periodStartPath.trim() || undefined,
        periodEnd: form.periodEndPath.trim() || undefined,
        accountLabel: form.accountLabelPath.trim() || undefined,
      },
      resetRule: form.resetRule,
      resetTimezone: form.resetTimezone || TIMEZONE,
      refreshMs: form.refreshMs,
      shared: form.shared || form.scope === "shared",
      officialPanelURL: form.officialPanelURL.trim() || undefined,
      reliability: form.reliability,
      key: form.authType === "none" ? undefined : form.key.trim() || undefined,
    };
  }

  async function save() {
    const input = buildInput();
    if (!input) return;
    const result = await run("save-generic", () => api.saveGenericAdapter(input));
    if (result && "ok" in result && result.ok) setOpen(false);
  }

  async function test() {
    const input = buildInput();
    if (!input) return;
    const result = await run("test-generic", () => api.testGenericAdapter(input));
    if (result) setTestMessage({ ok: result.ok, message: result.message });
  }

  async function remove() {
    if (!config) return;
    const result = await run("delete-generic", () => api.deleteGenericAdapter(config.id));
    if (result) setConfirmDelete(false);
  }

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((state) => ({ ...state, [key]: value }));
  }

  return (
    <div className="surface-card overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h3 className="flex items-center gap-2 font-display text-[13px] font-semibold text-ink">
            <Plug className="h-4 w-4 text-accent-soft" />
            Adaptador genérico de cota
          </h3>
          <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-ink-muted">
            Consulte um endpoint real e mapeie os campos JSON usados para uso, limite e reset. Nenhum valor é presumido quando a resposta não contém o
            campo. A credencial é armazenada no cofre e nunca é exibida de volta.
          </p>
        </div>
        {config ? (
          <Button size="sm" variant="secondary" onClick={openForm}>
            <Pencil className="h-3.5 w-3.5" />
            Editar
          </Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={openForm}>
            <Plus className="h-3.5 w-3.5" />
            Configurar
          </Button>
        )}
      </div>

      <div className="px-5 py-4">
        {config ? (
          <div className="rounded-xl border border-line bg-white/[0.015] p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] font-medium text-ink-soft">{config.label}</span>
              <Badge variant="outline" className="px-1.5 py-0 text-[8px]">
                {LIMIT_TYPE_LABEL[config.limitType]}
              </Badge>
              <ReliabilityBadge reliability={config.reliability} withTooltip={false} />
              {config.enabled ? <Badge variant="success" className="px-1.5 py-0 text-[8px]">ativo</Badge> : <Badge variant="neutral" className="px-1.5 py-0 text-[8px]">desativado</Badge>}
            </div>
            <div className="mt-1.5 break-all font-mono text-[10px] text-ink-faint">
              {config.method} {config.endpoint}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-ink-faint">
              <span>uso: {config.paths.used}</span>
              {config.paths.total ? <span>total: {config.paths.total}</span> : null}
              {config.paths.remaining ? <span>restante: {config.paths.remaining}</span> : null}
              <span>reset: {config.resetRule}</span>
              <span>atualizado {formatDateTime(config.updatedAt)}</span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => void test()} loading={pendingKey === "test-generic"}>
                <FlaskConical className="h-3.5 w-3.5" />
                Testar endpoint
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-3.5 w-3.5 text-danger" />
                Remover
              </Button>
              {testMessage ? (
                <span className={testMessage.ok ? "text-[10px] text-success" : "text-[10px] text-danger"}>{testMessage.message}</span>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-line px-4 py-5 text-center text-[11px] leading-relaxed text-ink-faint">
            Nenhum adaptador genérico configurado. Use esta opção para provedores sem integração nativa, desde que exista um endpoint real de cota.
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{config ? "Editar adaptador genérico" : "Novo adaptador genérico"}</DialogTitle>
            <DialogDescription>
              Os caminhos usam notação de ponto (ex.: <span className="font-mono">data.quota.used</span>). Campos ausentes permanecem indisponíveis.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="generic-endpoint">Endpoint HTTPS</Label>
                <Input
                  id="generic-endpoint"
                  value={form.endpoint}
                  onChange={(event) => update("endpoint", event.target.value)}
                  placeholder="https://api.exemplo.com/v1/quota"
                  spellCheck={false}
                />
              </div>
              <div>
                <Label htmlFor="generic-method">Método</Label>
                <Select id="generic-method" value={form.method} onChange={(event) => update("method", event.target.value as "GET" | "POST")}>
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="generic-auth">Autenticação</Label>
                <Select
                  id="generic-auth"
                  value={form.authType}
                  onChange={(event) => update("authType", event.target.value as FormState["authType"])}
                >
                  <option value="bearer">Bearer token</option>
                  <option value="header">Cabeçalho personalizado</option>
                  <option value="none">Sem autenticação</option>
                </Select>
              </div>
              {form.authType !== "none" ? (
                <div>
                  <Label htmlFor="generic-key">Chave / token</Label>
                  <Input
                    id="generic-key"
                    type="password"
                    value={form.key}
                    onChange={(event) => update("key", event.target.value)}
                    placeholder={config ? "Deixe vazio para manter a atual" : "Chave fornecida pelo provedor"}
                    autoComplete="off"
                    spellCheck={false}
                    className="font-mono text-[12px]"
                  />
                </div>
              ) : null}
              {form.authType === "header" ? (
                <div>
                  <Label htmlFor="generic-auth-header">Nome do cabeçalho</Label>
                  <Input
                    id="generic-auth-header"
                    value={form.authHeader}
                    onChange={(event) => update("authHeader", event.target.value)}
                    placeholder="X-Api-Key"
                    className="font-mono text-[12px]"
                  />
                </div>
              ) : null}
              <div className="sm:col-span-2">
                <Label htmlFor="generic-headers">Cabeçalhos extras (opcional)</Label>
                <Textarea
                  id="generic-headers"
                  value={form.headersText}
                  onChange={(event) => update("headersText", event.target.value)}
                  placeholder={"Accept: application/json\nX-Contract: 123"}
                  rows={2}
                  className="font-mono text-[11px]"
                />
              </div>
              {form.method === "POST" ? (
                <div className="sm:col-span-2">
                  <Label htmlFor="generic-body">Corpo JSON (opcional)</Label>
                  <Textarea
                    id="generic-body"
                    value={form.body}
                    onChange={(event) => update("body", event.target.value)}
                    placeholder={'{"account":"default"}'}
                    rows={2}
                    className="font-mono text-[11px]"
                  />
                </div>
              ) : null}
            </div>

            <div className="hairline" />

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="generic-type">Tipo de limite</Label>
                <Select id="generic-type" value={form.limitType} onChange={(event) => update("limitType", event.target.value as LimitType)}>
                  {TYPES.map((type) => (
                    <option key={type} value={type}>
                      {LIMIT_TYPE_LABEL[type]}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="generic-unit">Unidade</Label>
                <Select id="generic-unit" value={form.unit} onChange={(event) => update("unit", event.target.value as LimitUnit)}>
                  {UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="generic-scope">Escopo</Label>
                <Select id="generic-scope" value={form.scope} onChange={(event) => update("scope", event.target.value as LimitScope)}>
                  {SCOPES.map((scope) => (
                    <option key={scope} value={scope}>
                      {scope}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="generic-label">Rótulo exibido</Label>
                <Input id="generic-label" value={form.label} onChange={(event) => update("label", event.target.value)} maxLength={120} />
              </div>
              <div>
                <Label htmlFor="generic-reliability">Confiabilidade</Label>
                <Select
                  id="generic-reliability"
                  value={form.reliability}
                  onChange={(event) => update("reliability", event.target.value as FormState["reliability"])}
                >
                  <option value="official">Oficial</option>
                  <option value="header">Cabeçalho</option>
                  <option value="manual">Manual</option>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="generic-used">Caminho de uso *</Label>
                <Input id="generic-used" value={form.usedPath} onChange={(event) => update("usedPath", event.target.value)} placeholder="usage.used" className="font-mono text-[11px]" />
              </div>
              <div>
                <Label htmlFor="generic-total">Caminho do total</Label>
                <Input id="generic-total" value={form.totalPath} onChange={(event) => update("totalPath", event.target.value)} placeholder="usage.limit" className="font-mono text-[11px]" />
              </div>
              <div>
                <Label htmlFor="generic-remaining">Caminho do restante</Label>
                <Input id="generic-remaining" value={form.remainingPath} onChange={(event) => update("remainingPath", event.target.value)} placeholder="usage.remaining" className="font-mono text-[11px]" />
              </div>
              <div>
                <Label htmlFor="generic-reset">Caminho do reset</Label>
                <Input id="generic-reset" value={form.resetAtPath} onChange={(event) => update("resetAtPath", event.target.value)} placeholder="usage.reset_at" className="font-mono text-[11px]" />
              </div>
              <div>
                <Label htmlFor="generic-period-end">Caminho do fim do período</Label>
                <Input id="generic-period-end" value={form.periodEndPath} onChange={(event) => update("periodEndPath", event.target.value)} placeholder="period.end" className="font-mono text-[11px]" />
              </div>
              <div>
                <Label htmlFor="generic-period-start">Caminho do início do período</Label>
                <Input id="generic-period-start" value={form.periodStartPath} onChange={(event) => update("periodStartPath", event.target.value)} placeholder="period.start" className="font-mono text-[11px]" />
              </div>
              <div>
                <Label htmlFor="generic-account">Caminho da conta</Label>
                <Input id="generic-account" value={form.accountLabelPath} onChange={(event) => update("accountLabelPath", event.target.value)} placeholder="account.name" className="font-mono text-[11px]" />
              </div>
              <div>
                <Label htmlFor="generic-panel">Painel oficial (opcional)</Label>
                <Input id="generic-panel" value={form.officialPanelURL} onChange={(event) => update("officialPanelURL", event.target.value)} placeholder="https://…" />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="generic-reset-rule">Regra de reset</Label>
                <Select id="generic-reset-rule" value={form.resetRule} onChange={(event) => update("resetRule", event.target.value as ResetRule)}>
                  <option value="api">Fornecida pela API</option>
                  <option value="daily">Diária (fuso)</option>
                  <option value="weekly">Semanal (fuso)</option>
                  <option value="monthly">Mensal (fuso)</option>
                  <option value="rolling">Janela móvel</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="generic-timezone">Fuso do reset</Label>
                <Input id="generic-timezone" value={form.resetTimezone} onChange={(event) => update("resetTimezone", event.target.value)} placeholder="America/Sao_Paulo" />
              </div>
              <div>
                <Label htmlFor="generic-refresh">Intervalo (segundos)</Label>
                <Input
                  id="generic-refresh"
                  type="number"
                  min={30}
                  max={900}
                  value={Math.round(form.refreshMs / 1000)}
                  onChange={(event) => update("refreshMs", Math.max(30, Math.min(900, Number(event.target.value) || 60)) * 1000)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-[11px] text-ink-muted">
                <input type="checkbox" checked={form.enabled} onChange={(event) => update("enabled", event.target.checked)} className="h-3.5 w-3.5 accent-[#8b7bff]" />
                Adaptador ativo
              </label>
              <label className="flex items-center gap-2 text-[11px] text-ink-muted">
                <input
                  type="checkbox"
                  checked={form.shared}
                  onChange={(event) => update("shared", event.target.checked)}
                  className="h-3.5 w-3.5 accent-[#8b7bff]"
                />
                Cota compartilhada entre modelos
              </label>
            </div>

            {testMessage ? (
              <div
                className={
                  testMessage.ok
                    ? "rounded-lg border border-success/20 bg-success/[0.06] px-3 py-2 text-[11px] text-success"
                    : "rounded-lg border border-danger/20 bg-danger/[0.06] px-3 py-2 text-[11px] text-danger"
                }
              >
                {testMessage.message}
              </div>
            ) : null}
          </DialogBody>
          <DialogFooter className="sm:justify-between">
            <Button variant="ghost" onClick={() => void test()} loading={pendingKey === "test-generic"}>
              <FlaskConical className="h-3.5 w-3.5" />
              Testar sem salvar
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button variant="primary" onClick={() => void save()} loading={pendingKey === "save-generic"}>
                Salvar adaptador
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Remover adaptador genérico?"
        description="As consultas de cota feitas por este adaptador serão interrompidas. O histórico observado existente será mantido."
        confirmLabel="Remover"
        loading={pendingKey === "delete-generic"}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
