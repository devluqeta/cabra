import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BellRing,
  Cable,
  CircleAlert,
  Clock3,
  Database,
  Download,
  Eye,
  EyeOff,
  Gauge,
  HardDrive,
  KeyRound,
  Lock,
  Monitor,
  Moon,
  Palette,
  Plug,
  RefreshCw,
  Rocket,
  Server,
  ShieldCheck,
  Sun,
  Trash2,
  Unplug,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/common/page-header";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ErrorNotice, InfoTip } from "@/components/common/feedback";
import { StatusDot } from "@/components/common/status";
import { useBootstrap, useImportedCredentials, usePluginStatus, useSettings } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { useNow } from "@/hooks/use-now";
import { useUiStore } from "@/store/ui";
import { useAppearanceStore } from "@/store/appearance";
import { useTheme } from "@/themes/theme-provider";
import { THEME_MODES, type ThemeMode } from "@/themes/theme";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";
import { TIMEZONE, formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { cn, errorMessage } from "@/lib/utils";
import type { AppSettings, BootstrapData, DeepPartial } from "@shared/types";

const THRESHOLD_OPTIONS = [50, 60, 70, 80, 90, 95, 100];
const RETENTION_OPTIONS = [7, 30, 90, 180, 365, 730, 3650];

const SYNC_OPTIONS = [
  { value: 30_000, label: "30 segundos" },
  { value: 60_000, label: "1 minuto" },
  { value: 120_000, label: "2 minutos" },
  { value: 300_000, label: "5 minutos" },
  { value: 900_000, label: "15 minutos" },
];

const RESCAN_OPTIONS = [
  { value: 10_000, label: "10 segundos" },
  { value: 30_000, label: "30 segundos" },
  { value: 60_000, label: "1 minuto" },
  { value: 120_000, label: "2 minutos" },
  { value: 300_000, label: "5 minutos" },
];

const POLL_OPTIONS = [
  { value: 10_000, label: "10 segundos" },
  { value: 20_000, label: "20 segundos" },
  { value: 30_000, label: "30 segundos" },
  { value: 60_000, label: "1 minuto" },
  { value: 120_000, label: "2 minutos" },
  { value: 300_000, label: "5 minutos" },
];

const STALE_OPTIONS = [
  { value: 60_000, label: "1 minuto" },
  { value: 180_000, label: "3 minutos" },
  { value: 300_000, label: "5 minutos" },
  { value: 900_000, label: "15 minutos" },
  { value: 3_600_000, label: "1 hora" },
];

function applyPatch(base: AppSettings, patch: DeepPartial<AppSettings>): AppSettings {
  const result = { ...base } as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const existing = (base as unknown as Record<string, unknown>)[key];
    if (
      existing &&
      typeof existing === "object" &&
      !Array.isArray(existing) &&
      value &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      result[key] = { ...(existing as Record<string, unknown>), ...(value as Record<string, unknown>) };
    } else {
      result[key] = value;
    }
  }
  return result as unknown as AppSettings;
}

const CONNECTION_STATE_LABEL: Record<string, string> = {
  connected: "conectado",
  connecting: "conectando",
  disconnected: "desconectado",
  error: "erro",
};

const EVENT_STREAM_LABEL: Record<string, string> = {
  connected: "ao vivo",
  reconnecting: "reconectando",
  disconnected: "desconectado",
  disabled: "desativado",
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toLocaleString("pt-BR", { maximumFractionDigits: index === 0 ? 0 : 1 })} ${units[index]}`;
}

export function SettingsPage() {
  const { data, isLoading, isError, error, refetch } = useSettings();
  const { data: bootstrap } = useBootstrap();
  const { data: plugin, isFetching: pluginFetching, refetch: refetchPlugin } = usePluginStatus();
  const imported = useImportedCredentials();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const { run, pendingKey } = useAsyncAction();
  const now = useNow(15_000);
  const [draft, setDraft] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPluginInstall, setConfirmPluginInstall] = useState(false);
  const [confirmPluginRemove, setConfirmPluginRemove] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (data) setDraft(data);
  }, [data]);

  const connection = bootstrap?.connection;
  const system = bootstrap?.system;
  const sync = bootstrap?.sync;

  const connectionTone = useMemo(() => {
    if (!connection) return "neutral" as const;
    if (connection.state === "connected") return "success" as const;
    if (connection.state === "error") return "danger" as const;
    if (connection.state === "connecting") return "warning" as const;
    return "neutral" as const;
  }, [connection]);

  async function patch(value: DeepPartial<AppSettings>, key: string) {
    if (!draft) return;
    setDraft(applyPatch(draft, value));
    setSaving(key);
    try {
      const next = await api.updateSettings(value);
      setDraft(next);
      queryClient.setQueryData(qk.settings, next);
      queryClient.setQueryData<BootstrapData>(qk.bootstrap, (previous) =>
        previous ? { ...previous, settings: next } : previous,
      );
    } catch (patchError) {
      pushToast({
        kind: "error",
        title: "Não foi possível salvar a configuração",
        message: errorMessage(patchError),
      });
      void refetch();
    } finally {
      setSaving(null);
    }
  }

  async function savePassword() {
    if (password.trim().length < 8) {
      pushToast({
        kind: "error",
        title: "Senha curta demais",
        message: "Informe a senha completa da API local do OpenCode.",
      });
      return;
    }
    const result = await run("password", () => api.saveOpenCodePassword(password.trim()));
    if (result && "ok" in result && result.ok) {
      setPassword("");
      setShowPassword(false);
    }
  }

  function toggleThreshold(value: number) {
    if (!draft) return;
    const current = draft.alerts.thresholds;
    const next = current.includes(value)
      ? current.filter((threshold) => threshold !== value)
      : [...current, value].sort((a, b) => a - b);
    if (!next.length) {
      pushToast({
        kind: "warning",
        title: "Mantenha ao menos um limiar",
        message: "Os alertas precisam de pelo menos um patamar ativo.",
      });
      return;
    }
    void patch({ alerts: { thresholds: next } }, "thresholds");
  }

  if (isError && !draft) {
    return (
      <div>
        <PageHeader
          title="Configurações"
          subtitle="Preferências locais do Cabra, sem alterar o OpenCode."
        />
        <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
      </div>
    );
  }

  if (!draft) return <SettingsSkeleton />;

  const disabled = saving !== null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Preferências locais"
        title="Configurações"
        subtitle="Tudo é salvo somente neste computador. Nenhuma opção abaixo altera o comportamento, as credenciais ou as configurações de provedores do OpenCode."
        actions={
          <>
            <Badge variant={saving ? "info" : "neutral"} dot>
              {saving ? "salvando…" : "salvo automaticamente"}
            </Badge>
            <Button
              variant="secondary"
              onClick={() => void run("rediscover", () => api.rediscover())}
              loading={pendingKey === "rediscover"}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Redescobrir OpenCode
            </Button>
          </>
        }
      />

      <nav className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5">
        {[
          { href: "#conexao", label: "Conexão", icon: Cable },
          { href: "#aparencia", label: "Aparência", icon: Palette },
          { href: "#sincronizacao", label: "Sincronização", icon: RefreshCw },
          { href: "#alertas", label: "Alertas", icon: BellRing },
          { href: "#inicializacao", label: "Inicialização", icon: Rocket },
          { href: "#privacidade", label: "Privacidade", icon: ShieldCheck },
          { href: "#credenciais", label: "Credenciais", icon: KeyRound },
          { href: "#plugin", label: "Plugin", icon: Plug },
          { href: "#dados", label: "Dados", icon: Database },
        ].map((item) => (
          <button
            key={item.href}
            type="button"
            onClick={() => document.getElementById(item.href.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-line bg-ink/[0.02] px-2.5 text-[10px] font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink-soft"
          >
            <item.icon className="h-3 w-3" />
            {item.label}
          </button>
        ))}
      </nav>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <AppearanceCard />
          <Card id="conexao" className="scroll-mt-20">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Cable className="h-4 w-4 text-accent-soft" />
                  Conexão com o OpenCode
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  A descoberta automática não assume uma porta fixa: ela lê o arquivo de serviço, processos locais e o
                  último endpoint válido. O modo manual serve como alternativa.
                </p>
              </div>
              <Badge variant={connection?.state === "connected" ? "success" : "neutral"} dot>
                {connection ? CONNECTION_STATE_LABEL[connection.state] ?? connection.state : "desconhecido"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="opencode-mode">Modo de descoberta</Label>
                  <Select
                    id="opencode-mode"
                    value={draft.opencode.mode}
                    disabled={disabled}
                    onChange={(event) =>
                      void patch({ opencode: { mode: event.target.value as "auto" | "manual" } }, "mode")
                    }
                  >
                    <option value="auto">Automático (recomendado)</option>
                    <option value="manual">Endpoint manual</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="opencode-poll">Intervalo de verificação</Label>
                  <Select
                    id="opencode-poll"
                    value={String(draft.opencode.pollIntervalMs)}
                    disabled={disabled}
                    onChange={(event) =>
                      void patch({ opencode: { pollIntervalMs: Number(event.target.value) } }, "poll")
                    }
                  >
                    {POLL_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="opencode-url">URL manual da API local</Label>
                  <Input
                    id="opencode-url"
                    value={draft.opencode.manualURL}
                    disabled={disabled || draft.opencode.mode !== "manual"}
                    placeholder="http://127.0.0.1:28894"
                    spellCheck={false}
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? { ...current, opencode: { ...current.opencode, manualURL: event.target.value } }
                          : current,
                      )
                    }
                    onBlur={() =>
                      void patch({ opencode: { manualURL: draft.opencode.manualURL.trim() } }, "manual-url")
                    }
                  />
                  <p className="mt-1 text-[10px] text-ink-faint">
                    Usada apenas quando o modo manual está ativo. A autenticação continua sendo feita com a senha local.
                  </p>
                </div>
              </div>

              <div className="hairline" />

              <ToggleRow
                label="Descoberta automática"
                description="Procura o servidor local do OpenCode por arquivo de serviço e processo em execução."
                checked={draft.opencode.autoDiscover}
                disabled={disabled}
                onChange={(checked) => void patch({ opencode: { autoDiscover: checked } }, "autodiscover")}
              />
              <ToggleRow
                label="Capturar eventos em tempo real"
                description="Assina o fluxo SSE local para atualizar o painel com eventos reais do OpenCode."
                checked={draft.opencode.captureEvents}
                disabled={disabled}
                onChange={(checked) => void patch({ opencode: { captureEvents: checked } }, "capture")}
              />

              <div className="rounded-xl border border-line bg-ink/[0.015] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-3.5 w-3.5 text-ink-faint" />
                    <span className="text-[11px] font-medium text-ink-soft">Senha da API local</span>
                    <Badge variant={connection?.authSource === "none" ? "warning" : "success"} className="px-1.5 py-0 text-[8px]">
                      {connection?.authSource === "service-file"
                        ? "lida do service.json"
                        : connection?.authSource === "manual"
                          ? "salva no cofre"
                          : "não configurada"}
                    </Badge>
                  </div>
                  <Tooltip content="A senha é cifrada pelo Windows (DPAPI) e nunca é enviada à interface depois de salva.">
                    <span className="inline-flex items-center gap-1 text-[9px] text-ink-faint">
                      <Lock className="h-3 w-3" />
                      DPAPI
                    </span>
                  </Tooltip>
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-ink-faint">
                  Normalmente o Cabra usa a senha presente no arquivo de serviço do OpenCode. Preencha apenas se a
                  leitura automática não estiver disponível.
                </p>
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="Senha da API local"
                      onChange={(event) => setPassword(event.target.value)}
                      className="pr-9 font-mono text-[12px]"
                      aria-label="Senha da API local do OpenCode"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                      className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-ink-faint hover:bg-ink/[0.06] hover:text-ink"
                    >
                      {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => void savePassword()}
                    loading={pendingKey === "password"}
                    disabled={!password.trim()}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Salvar no cofre
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card id="sincronizacao" className="scroll-mt-20">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-accent-soft" />
                  Sincronização
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  Cada provedor tem seu próprio ritmo. OpenRouter e Token Harbor respeitam cache e limites de consulta;
                  provedores por cabeçalho não geram requisições artificiais.
                </p>
              </div>
              <InfoTip content="Intervalos menores aumentam a precisão, mas também o número de consultas externas. Falhas usam espera progressiva." />
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField
                  id="sync-openrouter"
                  label="OpenRouter"
                  value={draft.sync.openRouterMs}
                  options={SYNC_OPTIONS}
                  disabled={disabled}
                  onChange={(value) => void patch({ sync: { openRouterMs: value } }, "sync-openrouter")}
                />
                <SelectField
                  id="sync-tokenharbor"
                  label="Token Harbor"
                  value={draft.sync.tokenHarborMs}
                  options={SYNC_OPTIONS}
                  disabled={disabled}
                  onChange={(value) => void patch({ sync: { tokenHarborMs: value } }, "sync-tokenharbor")}
                />
                <SelectField
                  id="sync-generic"
                  label="Adaptadores genéricos"
                  value={draft.sync.genericMs}
                  options={SYNC_OPTIONS}
                  disabled={disabled}
                  onChange={(value) => void patch({ sync: { genericMs: value } }, "sync-generic")}
                />
                <SelectField
                  id="sync-rescan"
                  label="Releitura do histórico do OpenCode"
                  value={draft.sync.usageRescanMs}
                  options={RESCAN_OPTIONS}
                  disabled={disabled}
                  onChange={(value) => void patch({ sync: { usageRescanMs: value } }, "sync-rescan")}
                />
                <SelectField
                  id="sync-stale"
                  label="Marcar cota como desatualizada após"
                  value={draft.sync.staleAfterMs}
                  options={STALE_OPTIONS}
                  disabled={disabled}
                  onChange={(value) => void patch({ sync: { staleAfterMs: value } }, "sync-stale")}
                />
                <div className="rounded-lg border border-line/70 bg-ink/[0.015] px-3 py-2.5">
                  <div className="text-[9px] font-semibold uppercase tracking-[0.09em] text-ink-faint">
                    Próxima consulta
                  </div>
                  <div className="mt-1 text-[12px] text-ink-soft">
                    {sync?.nextSyncAt ? formatRelative(sync.nextSyncAt, now) : "Sob demanda"}
                  </div>
                  <div className="mt-0.5 text-[9px] text-ink-faint">
                    Última: {sync?.lastSyncAt ? formatDateTime(sync.lastSyncAt) : "ainda não houve"}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-line/70 pt-3">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void run("sync", () => api.syncNow())}
                  loading={pendingKey === "sync"}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sincronizar agora
                </Button>
                <span className="self-center text-[10px] text-ink-faint">
                  A sincronização manual consulta apenas fontes reais e não fabrica valores ausentes.
                </span>
              </div>
            </CardContent>
          </Card>

          <Card id="alertas" className="scroll-mt-20">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-accent-soft" />
                  Alertas
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  Patamares são aplicados individualmente a cada medidor de cota. Alertas repetidos usam chave de
                  ocorrência para não duplicar notificações.
                </p>
              </div>
              <Badge variant={draft.alerts.enabled ? "success" : "neutral"} dot>
                {draft.alerts.enabled ? "ativos" : "desativados"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <ToggleRow
                label="Alertas habilitados"
                description="Gera alertas no aplicativo quando um limite real cruza um patamar."
                checked={draft.alerts.enabled}
                disabled={disabled}
                onChange={(checked) => void patch({ alerts: { enabled: checked } }, "alerts-enabled")}
              />
              <ToggleRow
                label="Notificações nativas do Windows"
                description="Mostra uma notificação do sistema quando o aplicativo está em execução, inclusive minimizado."
                checked={draft.alerts.native}
                disabled={disabled || !draft.alerts.enabled}
                onChange={(checked) => void patch({ alerts: { native: checked } }, "alerts-native")}
              />

              <div>
                <div className="mb-1.5 flex items-center gap-1.5">
                  <span className="text-[11px] font-medium uppercase tracking-[0.09em] text-ink-muted">
                    Patamares de uso
                  </span>
                  <InfoTip content="Os patamares são independentes. Um alerta de 50% nunca é recalculado a partir de uma média entre provedores." />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {THRESHOLD_OPTIONS.map((threshold) => {
                    const active = draft.alerts.thresholds.includes(threshold);
                    return (
                      <button
                        key={threshold}
                        type="button"
                        disabled={disabled || !draft.alerts.enabled}
                        onClick={() => toggleThreshold(threshold)}
                        aria-pressed={active}
                        className={cn(
                          "inline-flex h-7 min-w-[52px] items-center justify-center rounded-md border px-2 text-[11px] font-semibold tabular transition-colors disabled:opacity-45",
                          active
                            ? threshold >= 90
                              ? "border-danger/30 bg-danger/10 text-danger"
                              : threshold >= 70
                                ? "border-warning/30 bg-warning/10 text-warning"
                                : "border-accent/30 bg-accent/10 text-accent-soft"
                            : "border-line bg-ink/[0.02] text-ink-faint hover:border-line-strong hover:text-ink-soft",
                        )}
                      >
                        {threshold}%
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-ink-faint">
                  {draft.alerts.thresholds.join(" · ")} — valores crescem em ordem. Cotas sem percentual conhecido nunca
                  disparam alertas de patamar.
                </p>
              </div>

              <div className="hairline" />

              <div className="grid gap-3 sm:grid-cols-2">
                <ToggleRow
                  label="Desconexão de provedor"
                  description="Quando um provedor monitorado deixa de responder."
                  checked={draft.alerts.providerDisconnect}
                  disabled={disabled}
                  onChange={(checked) => void patch({ alerts: { providerDisconnect: checked } }, "alerts-disconnect")}
                  compact
                />
                <ToggleRow
                  label="Falha de sincronização"
                  description="Quando uma consulta de cota falha repetidamente."
                  checked={draft.alerts.syncFailure}
                  disabled={disabled}
                  onChange={(checked) => void patch({ alerts: { syncFailure: checked } }, "alerts-sync")}
                  compact
                />
                <ToggleRow
                  label="Reset de cota"
                  description="Quando um período de cota realmente é renovado."
                  checked={draft.alerts.quotaReset}
                  disabled={disabled}
                  onChange={(checked) => void patch({ alerts: { quotaReset: checked } }, "alerts-reset")}
                  compact
                />
                <ToggleRow
                  label="Mudança de limite"
                  description="Quando a fonte altera um limite reportado."
                  checked={draft.alerts.limitChange}
                  disabled={disabled}
                  onChange={(checked) => void patch({ alerts: { limitChange: checked } }, "alerts-limit")}
                  compact
                />
              </div>
            </CardContent>
          </Card>

          <Card id="inicializacao" className="scroll-mt-20">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Rocket className="h-4 w-4 text-accent-soft" />
                  Inicialização
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  Controles opcionais. Nenhum processo em segundo plano é iniciado sem a sua escolha.
                </p>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <ToggleRow
                label="Iniciar com o Windows"
                description="Abre o Cabra ao entrar na conta, iniciando oculto na bandeja."
                checked={draft.startup.launchAtLogin}
                disabled={disabled}
                onChange={(checked) => void patch({ startup: { launchAtLogin: checked } }, "startup-login")}
              />
              <ToggleRow
                label="Minimizar para a bandeja"
                description="Ao fechar a janela, mantém o monitoramento em segundo plano na bandeja do sistema."
                checked={draft.startup.minimizeToTray}
                disabled={disabled}
                onChange={(checked) => void patch({ startup: { minimizeToTray: checked } }, "startup-tray")}
              />
              <ToggleRow
                label="Iniciar monitoramento ao abrir"
                description="Conecta ao OpenCode e inicia a coleta de uso e cotas automaticamente."
                checked={draft.startup.startMonitoring}
                disabled={disabled}
                onChange={(checked) => void patch({ startup: { startMonitoring: checked } }, "startup-monitor")}
              />
            </CardContent>
          </Card>

          <Card id="privacidade" className="scroll-mt-20">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-accent-soft" />
                  Privacidade e retenção
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  O Cabra armazena apenas metadados de telemetria: provedor, modelo, tokens, custo e horários.
                  Prompts, respostas, código e arquivos de projeto nunca são lidos nem gravados.
                </p>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <ToggleRow
                label="Armazenar identificadores de sessão"
                description="Permite detalhar o uso por sessão. Desativado, as sessões não são correlacionadas no histórico."
                checked={draft.privacy.storeSessionIDs}
                disabled={disabled}
                onChange={(checked) => void patch({ privacy: { storeSessionIDs: checked } }, "privacy-session")}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="retention">Retenção do histórico</Label>
                  <Select
                    id="retention"
                    value={String(draft.privacy.retentionDays)}
                    disabled={disabled}
                    onChange={(event) =>
                      void patch({ privacy: { retentionDays: Number(event.target.value) } }, "retention")
                    }
                  >
                    {RETENTION_OPTIONS.map((days) => (
                      <option key={days} value={days}>
                        {days >= 365 ? `${days / 365} ano(s)` : `${days} dias`}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Fuso horário</Label>
                  <div className="flex h-9 items-center gap-2 rounded-[9px] border border-line bg-ink/[0.02] px-3 text-[12px] text-ink-muted">
                    <Clock3 className="h-3.5 w-3.5 text-ink-faint" />
                    {TIMEZONE}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-line/70 bg-ink/[0.015] px-3 py-2.5">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                <p className="text-[10px] leading-relaxed text-ink-faint">
                  Telemetria externa permanece <span className="text-ink-muted">desativada</span> e não configurável. Os
                  dados nunca saem deste computador, exceto pelas consultas HTTPS feitas diretamente aos provedores.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card id="credenciais" className="scroll-mt-20">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-accent-soft" />
                  Credenciais e importação automática
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  Detecta credenciais do OpenCode (API local e auth.json), importa para o cofre DPAPI somente com
                  autorização e avisa quando novas chaves aparecem. A importação nunca altera o OpenCode.
                </p>
              </div>
              <Badge variant="success" dot>
                DPAPI
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <ToggleRow
                label="Importação automática"
                description="Quando ativada, novas credenciais importáveis são copiadas automaticamente para o cofre protegido."
                checked={draft.credentials.autoImport}
                disabled={disabled}
                onChange={(checked) => void patch({ credentials: { autoImport: checked } }, "auto-import")}
              />
              <ToggleRow
                label="Notificar novas credenciais"
                description="Exibe um aviso quando o OpenCode passa a ter credenciais novas ou alteradas."
                checked={draft.credentials.notifyOnNew}
                disabled={disabled}
                onChange={(checked) => void patch({ credentials: { notifyOnNew: checked } }, "notify-new")}
              />
              <ToggleRow
                label="Aviso automático habilitado"
                description="Desligue para silenciar o aviso. A detecção continua ativa e a importação manual permanece disponível."
                checked={!draft.credentials.notifyDismissed}
                disabled={disabled}
                onChange={(checked) => void patch({ credentials: { notifyDismissed: !checked } }, "notify-dismissed")}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="cred-scan">Intervalo de detecção</Label>
                  <Select
                    id="cred-scan"
                    value={String(draft.credentials.scanIntervalMs)}
                    disabled={disabled}
                    onChange={(event) => void patch({ credentials: { scanIntervalMs: Number(event.target.value) } }, "scan-interval")}
                  >
                    {[30_000, 60_000, 120_000, 300_000, 900_000].map((ms) => (
                      <option key={ms} value={ms}>
                        {ms < 60_000 ? `${ms / 1000} segundos` : `${ms / 60_000} minutos`}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex flex-col justify-end gap-1.5 sm:flex-row">
                  <Button
                    variant="secondary"
                    onClick={() => void run("sync-import", () => api.syncFromOpenCode())}
                    loading={pendingKey === "sync-import"}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Atualizar e importar
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => void run("scan-creds", () => api.scanCredentials())}
                    loading={pendingKey === "scan-creds"}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Verificar
                  </Button>
                </div>
              </div>

              <div className="rounded-lg border border-line/70 bg-ink/[0.015] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                    Credenciais importadas ({imported.data?.length ?? 0})
                  </span>
                  <Tooltip content="As chaves nunca são exibidas; apenas pré-visualizações mascaradas.">
                    <span className="inline-flex items-center gap-1 text-[9px] text-ink-faint">
                      <Lock className="h-3 w-3" /> mascaradas
                    </span>
                  </Tooltip>
                </div>
                {imported.data?.length ? (
                  <div className="space-y-1.5">
                    {imported.data.map((item) => (
                      <div key={`${item.providerID}-${item.importedAt}`} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-ink-soft">{item.providerName}</span>
                        <span className="font-mono text-[10px] text-ink-faint">{item.masked}</span>
                        <span className="shrink-0 text-[9px] text-ink-faint">{formatRelative(item.importedAt, now)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[10px] leading-relaxed text-ink-faint">
                    Nenhuma credencial importada ainda. Use “Atualizar e importar” ou execute o assistente novamente.
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void patch({ credentials: { onboardingCompletedAt: null } }, "onboarding-reset")}
                >
                  Executar assistente novamente
                </Button>
                {draft.credentials.notifyDismissed ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void patch({ credentials: { notifyDismissed: false } }, "notify-reactivate")}
                  >
                    Reativar notificações
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card id="plugin" className="scroll-mt-20">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Plug className="h-4 w-4 text-accent-soft" />
                  Plugin opcional de cabeçalhos
                </CardTitle>
                <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-ink-muted">
                  Instala um plugin local no OpenCode para capturar apenas cabeçalhos reais de rate limit
                  (<span className="font-mono">x-ratelimit-*</span> e <span className="font-mono">retry-after</span>). O
                  plugin não lê prompts nem altera o comportamento do OpenCode. A configuração original é copiada antes
                  de qualquer alteração.
                </p>
              </div>
              {plugin ? (
                <Badge variant={plugin.installed ? "success" : plugin.enabled ? "warning" : "neutral"} dot>
                  {plugin.installed ? "instalado" : plugin.enabled ? "configurado" : "não instalado"}
                </Badge>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              {plugin?.error ? (
                <div className="rounded-lg border border-danger/20 bg-danger/[0.06] px-3 py-2 text-[10px] text-danger">
                  {plugin.error}
                </div>
              ) : null}
              <div className="grid gap-2 text-[10px] sm:grid-cols-2">
                <PluginFact label="Arquivo do plugin" value={plugin?.path ?? "não instalado"} mono />
                <PluginFact label="Configuração do OpenCode" value={plugin?.configPath ?? "não encontrada"} mono />
                <PluginFact label="Receptor local" value={plugin?.telemetryPort ? `127.0.0.1:${plugin.telemetryPort}` : "parado"} mono />
                <PluginFact label="Token do receptor" value={plugin?.telemetryTokenPresent ? "presente no cofre" : "ausente"} />
                <PluginFact label="Cabeçalhos capturados" value={formatNumber(plugin?.headersCaptured ?? 0)} />
                <PluginFact
                  label="Última telemetria"
                  value={plugin?.lastTelemetryAt ? formatDateTime(plugin.lastTelemetryAt) : "nunca"}
                />
              </div>
              {plugin?.requiresRestart ? (
                <div className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/[0.05] px-3 py-2">
                  <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                  <p className="text-[10px] leading-relaxed text-warning/90">
                    Reinicie o OpenCode Desktop para carregar a alteração de plugin. O Cabra não reinicia nem
                    interrompe o OpenCode automaticamente.
                  </p>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
                {plugin?.enabled ? (
                  <Button variant="danger" size="sm" onClick={() => setConfirmPluginRemove(true)}>
                    <Unplug className="h-3.5 w-3.5" />
                    Remover plugin
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => setConfirmPluginInstall(true)}>
                    <Plug className="h-3.5 w-3.5" />
                    Instalar plugin
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => void refetchPlugin()} loading={pluginFetching}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Atualizar estado
                </Button>
                <span className="text-[9px] text-ink-faint">
                  Sem o plugin, provedores como Groq permanecem com cota indisponível para consulta automática.
                </span>
              </div>
            </CardContent>
          </Card>

          <Card id="dados" className="scroll-mt-20">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-accent-soft" />
                  Dados e histórico
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  Banco SQLite local com migrações. Exportações e limpeza afetam apenas o banco do Cabra; o banco
                  do OpenCode é somente leitura.
                </p>
              </div>
              <Link to="/usage" className="inline-flex items-center gap-1 text-[10px] text-ink-faint hover:text-ink-soft">
                Gerenciar uso
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <div className="grid gap-2 sm:grid-cols-2">
                <PluginFact label="Banco local" value={system?.databasePath ?? "—"} mono />
                <PluginFact label="Diretório de dados" value={system?.dataDir ?? "—"} mono />
                <PluginFact label="Tamanho do banco" value={system ? formatBytes(system.databaseBytes) : "—"} />
                <PluginFact label="Linhas de histórico" value={system ? formatNumber(system.historyRows) : "—"} />
                <PluginFact label="Cofre" value={system?.vaultBackend ?? "—"} />
                <PluginFact
                  label="Criptografia do sistema"
                  value={system?.encryptionAvailable ? "disponível" : "indisponível"}
                />
              </div>
              <div className="flex flex-wrap gap-2 border-t border-line/70 pt-3">
                <Button asChild variant="secondary" size="sm">
                  <Link to="/usage">
                    <Download className="h-3.5 w-3.5" />
                    Exportar CSV / JSON
                  </Link>
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                  Limpar histórico local
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-4 w-4 text-ink-faint" />
                Estado agora
              </CardTitle>
              <StatusDot tone={connectionTone} pulse={connection?.state === "connected"} />
            </CardHeader>
            <CardContent className="space-y-2.5 pt-4 text-[11px]">
              <SideRow label="OpenCode" value={connection?.state === "connected" ? "conectado" : connection?.state ?? "desconhecido"} />
              <SideRow label="Endpoint" value={connection?.url ?? "não descoberto"} mono />
              <SideRow label="Versão" value={connection?.version ?? "—"} />
              <SideRow label="Eventos SSE" value={connection?.eventStream ? EVENT_STREAM_LABEL[connection.eventStream] ?? connection.eventStream : "—"} />
              <SideRow
                label="Último evento"
                value={connection?.lastEventAt ? formatRelative(connection.lastEventAt, now) : "—"}
              />
              <SideRow label="Última sincronização" value={sync?.lastSyncAt ? formatRelative(sync.lastSyncAt, now) : "—"} />
              <SideRow label="Proteção do cofre" value={system?.encryptionAvailable ? "DPAPI ativa" : "indisponível"} />
              <SideRow label="Coleta" value={bootstrap?.monitoringPaused ? "pausada" : "ativa"} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Atalhos</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 pt-3">
              {[
                { to: "/quotas", label: "Cotas e medidores", icon: Gauge },
                { to: "/providers", label: "Provedores e credenciais", icon: Cable },
                { to: "/activity", label: "Linha do tempo", icon: Clock3 },
                { to: "/diagnostics", label: "Diagnóstico completo", icon: HardDrive },
              ].map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[11px] text-ink-muted transition-colors hover:bg-ink/[0.035] hover:text-ink-soft"
                >
                  <item.icon className="h-3.5 w-3.5 text-ink-faint" />
                  <span className="flex-1">{item.label}</span>
                  <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                </Link>
              ))}
            </CardContent>
          </Card>

          <div className="rounded-xl border border-line/70 bg-ink/[0.015] px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-ink-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-success" />
              Sem conteúdo de conversa
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-ink-faint">
              Este aplicativo registra apenas telemetria de uso. Credenciais são cifradas pelo Windows e nunca são
              exibidas por completo, registradas em logs ou gravadas em texto puro.
            </p>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmPluginInstall}
        onOpenChange={setConfirmPluginInstall}
        title="Instalar plugin de telemetria no OpenCode?"
        description="O Cabra criará um backup do opencode.json antes de adicionar o plugin e um receptor local em 127.0.0.1 para receber apenas cabeçalhos de rate limit. Nenhum prompt ou resposta é transmitido. É necessário reiniciar o OpenCode Desktop depois."
        confirmLabel="Instalar plugin"
        tone="primary"
        loading={pendingKey === "plugin-install"}
        onConfirm={async () => {
          const result = await run("plugin-install", () => api.installPlugin());
          if (result && "ok" in result && result.ok) {
            setConfirmPluginInstall(false);
            void refetchPlugin();
          }
        }}
      />

      <ConfirmDialog
        open={confirmPluginRemove}
        onOpenChange={setConfirmPluginRemove}
        title="Remover plugin do OpenCode?"
        description="A entrada do plugin será removida do opencode.json e os arquivos locais do plugin serão apagados. Uma cópia de segurança da configuração é mantida. Reinicie o OpenCode Desktop para aplicar."
        confirmLabel="Remover plugin"
        loading={pendingKey === "plugin-remove"}
        onConfirm={async () => {
          const result = await run("plugin-remove", () => api.removePlugin());
          if (result && "ok" in result && result.ok) {
            setConfirmPluginRemove(false);
            void refetchPlugin();
          }
        }}
      />

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Limpar todo o histórico local?"
        description="Isso apaga as linhas de uso importadas do OpenCode neste aplicativo. O banco, as credenciais e as configurações do OpenCode não serão alterados. Esta ação não pode ser desfeita."
        confirmLabel="Limpar histórico"
        loading={pendingKey === "clear-history"}
        onConfirm={async () => {
          const result = await run("clear-history", () => api.clearHistory());
          if (result) setConfirmClear(false);
        }}
      />
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
  compact,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3",
        compact ? "rounded-lg border border-line/60 bg-ink/[0.012] px-3 py-2.5" : "py-0.5",
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-soft">{label}</div>
        {description ? <div className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">{description}</div> : null}
      </div>
      <Switch
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        aria-label={label}
        className="mt-0.5 shrink-0"
      />
    </div>
  );
}

function SelectField({
  id,
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  options: Array<{ value: number; label: string }>;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Select
        id={id}
        value={String(value)}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

function PluginFact({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0 rounded-lg border border-line/60 bg-ink/[0.012] px-2.5 py-2">
      <div className="text-[8px] font-semibold uppercase tracking-[0.09em] text-ink-faint">{label}</div>
      <div className={cn("mt-0.5 break-all text-[10px] leading-relaxed text-ink-muted", mono && "font-mono")}>{value}</div>
    </div>
  );
}

function SideRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3">
      <span className="shrink-0 text-ink-faint">{label}</span>
      <span className={cn("min-w-0 truncate text-right text-ink-muted", mono && "font-mono text-[10px]")}>{value}</span>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-5">
      <div>
        <Skeleton className="h-7 w-48" />
        <Skeleton className="mt-2 h-3 w-[430px] max-w-full" />
      </div>
      <div className="flex gap-2">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-7 w-24 rounded-full" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="surface-card p-5">
              <Skeleton className="h-3 w-40" />
              <Skeleton className="mt-2 h-2.5 w-2/3" />
              <Skeleton className="mt-5 h-28 w-full" />
            </div>
          ))}
        </div>
        <div className="space-y-4">
          <div className="surface-card p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-5 h-44 w-full" />
          </div>
          <div className="surface-card p-5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="mt-5 h-24 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
const APPEARANCE_OPTIONS: Array<{ mode: ThemeMode; label: string; description: string; icon: typeof Sun }> = [
  { mode: "light", label: "Claro", description: "Papel branco com vermelho neon e superfícies neutras.", icon: Sun },
  { mode: "dark", label: "Escuro", description: "Tinta da noite com vermelho neon e superfícies neutras.", icon: Moon },
  { mode: "system", label: "Automático", description: "Segue a preferência do Windows.", icon: Monitor },
];

function AppearanceCard() {
  const { mode, setMode } = useTheme();
  const mascotVisible = useAppearanceStore((state) => state.mascotVisible);
  const setMascotVisible = useAppearanceStore((state) => state.setMascotVisible);

  return (
    <Card id="aparencia" className="scroll-mt-20">
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-accent-soft" />
            Aparência
          </CardTitle>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            Tema claro, escuro ou automático com alternância instantânea e persistente. As preferências ficam salvas
            apenas neste computador.
          </p>
        </div>
        <Badge variant="accent">{mode === "system" ? "automático" : mode === "dark" ? "escuro" : "claro"}</Badge>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <div role="radiogroup" aria-label="Tema" className="grid gap-2 sm:grid-cols-3">
          {APPEARANCE_OPTIONS.map((option) => {
            const active = mode === option.mode;
            const Icon = option.icon;
            return (
              <button
                key={option.mode}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMode(option.mode)}
                className={cn(
                  "flex flex-col items-start gap-1.5 rounded-xl border px-3 py-3 text-left transition-colors",
                  active ? "border-accent/45 bg-accent/[0.07]" : "border-line bg-ink/[0.015] hover:border-line-strong",
                )}
              >
                <span className={cn("inline-flex items-center gap-1.5 text-[12px] font-semibold", active ? "text-ink" : "text-ink-soft")}>
                  <Icon className="h-3.5 w-3.5" /> {option.label}
                </span>
                <span className="text-[10px] leading-snug text-ink-faint">{option.description}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-start justify-between gap-3 border-t border-line pt-3">
          <div>
            <div className="text-[12px] font-bold text-ink-soft">Mascote flutuante</div>
            <div className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">
              Preferência local de visibilidade da sobreposição do mascote dentro da janela.
            </div>
          </div>
          <Switch checked={mascotVisible} onCheckedChange={setMascotVisible} aria-label="Mascote flutuante visível" />
        </div>
      </CardContent>
    </Card>
  );
}
