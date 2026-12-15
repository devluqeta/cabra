import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  Copy,
  Database,
  HardDrive,
  KeyRound,
  Plug,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Stethoscope,
  Terminal,
  Wifi,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, SectionHeading } from "@/components/common/page-header";
import { ErrorNotice, InfoTip } from "@/components/common/feedback";
import { ReliabilityBadge, StatusDot } from "@/components/common/status";
import { useBootstrap, useDiagnostics, usePluginStatus } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { useNow } from "@/hooks/use-now";
import { useUiStore } from "@/store/ui";
import { api } from "@/lib/api";
import { TIMEZONE, formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { cn, errorMessage } from "@/lib/utils";
import type { AppDiagnostics, ConnectionStatus, DiagnosticStep } from "@shared/types";

const SSE_LABEL: Record<ConnectionStatus["eventStream"], string> = {
  connected: "conectado",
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

function stepTone(state: DiagnosticStep["state"]): "success" | "warning" | "danger" | "neutral" {
  if (state === "ok") return "success";
  if (state === "warning") return "warning";
  if (state === "error") return "danger";
  return "neutral";
}

export function DiagnosticsPage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useDiagnostics();
  const { data: bootstrap } = useBootstrap();
  const { data: plugin } = usePluginStatus();
  const { run, pendingKey } = useAsyncAction();
  const pushToast = useUiStore((state) => state.pushToast);
  const now = useNow(15_000);
  const [copied, setCopied] = useState(false);

  const diagnostics = data;
  const connection = diagnostics?.connection ?? bootstrap?.connection;
  const system = diagnostics?.system ?? bootstrap?.system;
  const sync = diagnostics?.sync ?? bootstrap?.sync;

  const stepCounts = useMemo(() => {
    const steps = connection?.diagnostics ?? [];
    return {
      ok: steps.filter((step) => step.state === "ok").length,
      warning: steps.filter((step) => step.state === "warning").length,
      error: steps.filter((step) => step.state === "error").length,
    };
  }, [connection?.diagnostics]);

  const overall = useMemo(() => {
    if (!connection) return { label: "Verificando", tone: "neutral" as const, hint: "Aguardando a primeira leitura local." };
    if (connection.state === "connected" && diagnostics?.database.ok !== false) {
      return {
        label: "Operacional",
        tone: "success" as const,
        hint: "API local, banco e eventos em estado normal.",
      };
    }
    if (connection.state === "error" || (diagnostics && !diagnostics.database.ok)) {
      return {
        label: "Requer atenção",
        tone: "danger" as const,
        hint: connection.lastError ?? diagnostics?.database.message ?? "Verifique os itens abaixo.",
      };
    }
    return {
      label: "Parcial",
      tone: "warning" as const,
      hint: "Alguns recursos dependem do OpenCode Desktop em execução.",
    };
  }, [connection, diagnostics]);

  async function copyReport() {
    const payload = {
      generatedAt: new Date().toISOString(),
      app: system ? { version: system.appVersion, electron: system.electronVersion, node: system.nodeVersion, platform: system.platform } : null,
      connection: connection
        ? {
            state: connection.state,
            url: connection.url,
            version: connection.version,
            eventStream: connection.eventStream,
            lastConnectedAt: connection.lastConnectedAt,
            lastEventAt: connection.lastEventAt,
            lastError: connection.lastError,
            diagnostics: connection.diagnostics,
          }
        : null,
      sync: sync
        ? {
            running: sync.running,
            lastSyncAt: sync.lastSyncAt,
            lastError: sync.lastError,
            nextSyncAt: sync.nextSyncAt,
          }
        : null,
      database: diagnostics?.database ?? null,
      openCodeDatabase: diagnostics?.openCodeDatabase ?? null,
      plugin: plugin
        ? {
            installed: plugin.installed,
            enabled: plugin.enabled,
            requiresRestart: plugin.requiresRestart,
            telemetryCount: plugin.telemetryCount,
            headersCaptured: plugin.headersCaptured,
            error: plugin.error,
          }
        : null,
      quotaSources: diagnostics?.quotaSources ?? [],
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      pushToast({
        kind: "success",
        title: "Relatório copiado",
        message: "O relatório contém apenas diagnóstico técnico, sem credenciais ou conteúdo de conversa.",
      });
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      pushToast({
        kind: "warning",
        title: "Não foi possível copiar automaticamente",
        message: "Selecione o texto exibido na tela para copiar manualmente.",
      });
    }
  }

  if (isError && !data) {
    return (
      <div>
        <PageHeader
          title="Diagnóstico"
          subtitle="Estado real da conexão local, banco, importador e fontes de cota."
        />
        <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />
      </div>
    );
  }

  if (!diagnostics) return <DiagnosticsSkeleton />;

  const pluginStatus = plugin ?? diagnostics.plugin;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Ferramentas de suporte"
        title="Diagnóstico"
        subtitle="Verificação somente leitura da instância local do OpenCode, do banco do Cabra e das fontes de cota. Nenhum segredo é exibido."
        actions={
          <>
            <Button variant="secondary" onClick={() => void copyReport()}>
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copiado" : "Copiar relatório"}
            </Button>
            <Button
              variant="secondary"
              onClick={() => void run("rediscover", () => api.rediscover())}
              loading={pendingKey === "rediscover"}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Redescobrir
            </Button>
            <Button variant="primary" onClick={() => void refetch()} loading={isFetching}>
              <RefreshCw className="h-3.5 w-3.5" />
              Atualizar
            </Button>
          </>
        }
      />

      <div
        className={cn(
          "flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
          overall.tone === "success"
            ? "border-success/20 bg-success/[0.05]"
            : overall.tone === "danger"
              ? "border-danger/25 bg-danger/[0.06]"
              : "border-warning/20 bg-warning/[0.05]",
        )}
      >
        <div className="flex items-start gap-2.5">
          <span
            className={cn(
              "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border",
              overall.tone === "success"
                ? "border-success/25 bg-success/10 text-success"
                : overall.tone === "danger"
                  ? "border-danger/25 bg-danger/10 text-danger"
                  : "border-warning/25 bg-warning/10 text-warning",
            )}
          >
            {overall.tone === "success" ? <CircleCheck className="h-4 w-4" /> : <CircleAlert className="h-4 w-4" />}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-medium text-ink">Estado geral: {overall.label}</span>
              <Badge variant={overall.tone === "success" ? "success" : overall.tone === "danger" ? "danger" : "warning"} dot>
                {stepCounts.error > 0
                  ? `${stepCounts.error} erro(s)`
                  : stepCounts.warning > 0
                    ? `${stepCounts.warning} aviso(s)`
                    : `${stepCounts.ok} verificações ok`}
              </Badge>
            </div>
            <div className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">{overall.hint}</div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => void run("sync", () => api.syncNow())} loading={pendingKey === "sync"}>
            <RefreshCw className="h-3.5 w-3.5" />
            Sincronizar
          </Button>
          <Button size="sm" variant="ghost" asChild>
            <Link to="/settings#conexao">Configurar conexão</Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <DiagStat
          label="API local"
          value={connection?.state === "connected" ? "Conectada" : connection?.state === "error" ? "Erro" : connection?.state ?? "—"}
          hint={connection?.url ?? "Endpoint não descoberto"}
          tone={connection?.state === "connected" ? "success" : connection?.state === "error" ? "danger" : "warning"}
          icon={Server}
        />
        <DiagStat
          label="Eventos SSE"
          value={connection ? SSE_LABEL[connection.eventStream] : "—"}
          hint={connection?.lastEventAt ? `último ${formatRelative(connection.lastEventAt, now)}` : "nenhum evento recebido"}
          tone={connection?.eventStream === "connected" ? "success" : connection?.eventStream === "reconnecting" ? "warning" : "neutral"}
          icon={Radio}
        />
        <DiagStat
          label="Banco local"
          value={diagnostics.database.ok ? "Íntegro" : "Falha"}
          hint={`${formatNumber(diagnostics.database.tables)} tabelas · ${formatNumber(diagnostics.database.migrations)} migrações`}
          tone={diagnostics.database.ok ? "success" : "danger"}
          icon={Database}
        />
        <DiagStat
          label="Importador OpenCode"
          value={diagnostics.openCodeDatabase.readable ? "Legível" : diagnostics.openCodeDatabase.found ? "Ilegível" : "Ausente"}
          hint={`${formatNumber(diagnostics.openCodeDatabase.usageRows)} linhas de uso · ${formatNumber(diagnostics.openCodeDatabase.assistantMessages)} mensagens`}
          tone={diagnostics.openCodeDatabase.readable ? "success" : "warning"}
          icon={HardDrive}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Wifi className="h-4 w-4 text-accent-soft" />
                  Verificações de conexão
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  Passos executados pela descoberta local. Nenhuma porta fixa é presumida.
                </p>
              </div>
              <Badge variant={connection?.eventStream === "connected" ? "success" : "neutral"}>
                {diagnostics.connection.reconnectAttempts} tentativa(s)
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2 pt-4">
              {diagnostics.connection.diagnostics.length ? (
                diagnostics.connection.diagnostics.map((step) => (
                  <div key={step.id} className="flex items-start gap-2.5 rounded-lg border border-line/60 bg-ink/[0.012] px-3 py-2.5">
                    <StatusDot tone={stepTone(step.state)} className="mt-1.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-ink-soft">{step.label}</span>
                        <span className="text-[9px] uppercase tracking-wide text-ink-faint">{step.id}</span>
                      </div>
                      <p className="mt-0.5 break-words text-[10px] leading-relaxed text-ink-muted">{step.detail}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-[11px] text-ink-faint">
                  Nenhuma verificação disponível. Use Redescobrir para executar a descoberta novamente.
                </div>
              )}
              {connection?.lastError ? (
                <div className="rounded-lg border border-danger/20 bg-danger/[0.06] px-3 py-2 text-[10px] leading-relaxed text-danger">
                  {connection.lastError}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-accent-soft" />
                  Banco do Cabra
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  SQLite local com migrações versionadas e índices para consultas por período, provedor e modelo.
                </p>
              </div>
              <Badge variant={diagnostics.database.ok ? "success" : "danger"} dot>
                {diagnostics.database.ok ? "ok" : "falha"}
              </Badge>
            </CardHeader>
            <CardContent className="grid gap-2 pt-4 sm:grid-cols-2">
              <Fact label="Mensagem" value={diagnostics.database.message} />
              <Fact label="Tabelas" value={formatNumber(diagnostics.database.tables)} />
              <Fact label="Migrações aplicadas" value={formatNumber(diagnostics.database.migrations)} />
              <Fact label="Última migração" value={diagnostics.database.lastMigration ?? "—"} mono />
              <Fact label="Arquivo" value={system?.databasePath ?? "—"} mono wide />
              <Fact label="Tamanho" value={system ? formatBytes(system.databaseBytes) : "—"} />
              <Fact label="Linhas de uso" value={system ? formatNumber(system.historyRows) : "—"} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4 text-accent-soft" />
                  Banco do OpenCode
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  Leitura somente leitura dos metadados de mensagens assistentes. Prompts, respostas e código não são
                  extraídos.
                </p>
              </div>
              <Badge
                variant={diagnostics.openCodeDatabase.readable ? "success" : diagnostics.openCodeDatabase.found ? "warning" : "neutral"}
                dot
              >
                {diagnostics.openCodeDatabase.readable ? "legível" : diagnostics.openCodeDatabase.found ? "sem acesso" : "não encontrado"}
              </Badge>
            </CardHeader>
            <CardContent className="grid gap-2 pt-4 sm:grid-cols-2">
              <Fact label="Caminho" value={diagnostics.openCodeDatabase.path || "—"} mono wide />
              <Fact label="Mensagem" value={diagnostics.openCodeDatabase.message} wide />
              <Fact label="Mensagens assistentes" value={formatNumber(diagnostics.openCodeDatabase.assistantMessages)} />
              <Fact label="Linhas com uso" value={formatNumber(diagnostics.openCodeDatabase.usageRows)} />
              <Fact label="Cursor de importação" value={diagnostics.openCodeDatabase.cursorAt ? formatDateTime(diagnostics.openCodeDatabase.cursorAt) : "início"} />
              <Fact label="Última importação" value={diagnostics.openCodeDatabase.lastImportedAt ? formatDateTime(diagnostics.openCodeDatabase.lastImportedAt) : "nunca"} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-accent-soft" />
                  Fontes de cota
                </CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  Estado do último ciclo por adaptador. Erros são exibidos exatamente como retornados pela fonte.
                </p>
              </div>
              <Badge variant="neutral">{diagnostics.quotaSources.length}</Badge>
            </CardHeader>
            <CardContent className="pt-3">
              {diagnostics.quotaSources.length ? (
                <div className="space-y-1.5">
                  {diagnostics.quotaSources.map((source) => (
                    <div
                      key={source.providerID}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line/60 bg-ink/[0.012] px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[11px] font-medium text-ink-soft">{source.providerName}</span>
                          <span className="font-mono text-[9px] text-ink-faint">{source.adapter}</span>
                        </div>
                        {source.error ? (
                          <div className="mt-0.5 line-clamp-2 text-[9px] leading-relaxed text-danger">{source.error}</div>
                        ) : (
                          <div className="mt-0.5 text-[9px] text-ink-faint">
                            {source.lastSyncAt ? `sincronizado ${formatRelative(source.lastSyncAt, now)}` : "ainda não sincronizado"}
                          </div>
                        )}
                      </div>
                      <ReliabilityBadge reliability={source.reliability} className="px-1.5 py-0 text-[8px]" />
                      <span className="text-[9px] text-ink-faint">{source.providerID}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-[11px] text-ink-faint">
                  Nenhuma fonte de cota registrada até agora.
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-ink-faint" />
                Sistema
              </CardTitle>
              <Badge variant={system?.isPackaged ? "accent" : "neutral"}>
                {system?.isPackaged ? "instalado" : "desenvolvimento"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2 pt-4">
              <SideRow label="Aplicativo" value={system?.appVersion ?? "—"} />
              <SideRow label="OpenCode" value={system?.openCodeVersion ?? connection?.version ?? "—"} />
              <SideRow label="Electron" value={system?.electronVersion ?? "—"} />
              <SideRow label="Node.js" value={system?.nodeVersion ?? "—"} />
              <SideRow label="Plataforma" value={system?.platform ?? "—"} />
              <SideRow label="Iniciado em" value={system ? formatDateTime(system.startedAt) : "—"} />
              <SideRow label="Fuso" value={TIMEZONE} />
              <SideRow label="Processo OpenCode" value={connection?.pid ? String(connection.pid) : "não detectado"} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-ink-faint" />
                Cofre e privacidade
              </CardTitle>
              <Badge variant={system?.encryptionAvailable ? "success" : "danger"} dot>
                {system?.encryptionAvailable ? "protegido" : "indisponível"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2 pt-4">
              <SideRow label="Backend do cofre" value={system?.vaultBackend ?? "—"} />
              <SideRow label="Criptografia" value={system?.safeStorageBackend ?? (system?.encryptionAvailable ? "DPAPI" : "—")} />
              <SideRow label="Diretório de dados" value={system?.dataDir ?? "—"} mono />
              <SideRow label="Telemetria externa" value="desativada" />
              <SideRow label="Conteúdo de conversa" value="nunca armazenado" />
              <div className="mt-2 rounded-lg border border-line/60 bg-ink/[0.012] px-2.5 py-2 text-[9px] leading-relaxed text-ink-faint">
                Credenciais são cifradas pelo sistema operacional. Nenhum valor completo é retornado para a interface,
                enviado a logs ou gravado em texto puro.
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 text-ink-faint" />
                Sincronização
              </CardTitle>
              <StatusDot tone={sync?.running ? "info" : sync?.lastError ? "danger" : "success"} pulse={sync?.running} />
            </CardHeader>
            <CardContent className="space-y-2 pt-4">
              <SideRow label="Estado" value={sync?.running ? "em execução" : "ociosa"} />
              <SideRow label="Fase" value={sync?.phase || "—"} />
              <SideRow label="Última sincronização" value={sync?.lastSyncAt ? formatRelative(sync.lastSyncAt, now) : "—"} />
              <SideRow label="Sincronização completa" value={sync?.lastFullSyncAt ? formatDateTime(sync.lastFullSyncAt) : "—"} />
              <SideRow label="Próxima" value={sync?.nextSyncAt ? formatRelative(sync.nextSyncAt, now) : "sob demanda"} />
              {sync?.lastError ? (
                <div className="rounded-lg border border-danger/20 bg-danger/[0.06] px-2.5 py-2 text-[9px] leading-relaxed text-danger">
                  {sync.lastError}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Plug className="h-4 w-4 text-ink-faint" />
                Plugin de cabeçalhos
              </CardTitle>
              <Badge variant={pluginStatus.installed ? "success" : pluginStatus.enabled ? "warning" : "neutral"} dot>
                {pluginStatus.installed ? "instalado" : pluginStatus.enabled ? "pendente" : "não instalado"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2 pt-4">
              <SideRow label="Receptor" value={pluginStatus.telemetryPort ? `127.0.0.1:${pluginStatus.telemetryPort}` : "parado"} />
              <SideRow label="Token" value={pluginStatus.telemetryTokenPresent ? "presente" : "ausente"} />
              <SideRow label="Eventos recebidos" value={formatNumber(pluginStatus.telemetryCount)} />
              <SideRow label="Cabeçalhos capturados" value={formatNumber(pluginStatus.headersCaptured)} />
              <SideRow label="Última telemetria" value={pluginStatus.lastTelemetryAt ? formatDateTime(pluginStatus.lastTelemetryAt) : "nunca"} />
              {pluginStatus.error ? (
                <div className="rounded-lg border border-danger/20 bg-danger/[0.06] px-2.5 py-2 text-[9px] leading-relaxed text-danger">
                  {pluginStatus.error}
                </div>
              ) : null}
              {pluginStatus.requiresRestart ? (
                <div className="rounded-lg border border-warning/20 bg-warning/[0.05] px-2.5 py-2 text-[9px] leading-relaxed text-warning/90">
                  Reinicie o OpenCode Desktop para aplicar a alteração.
                </div>
              ) : null}
              <Button asChild size="sm" variant="secondary" className="mt-1 w-full">
                <Link to="/settings#plugin">
                  Gerenciar plugin
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-ink-faint" />
                Caminhos detectados
              </CardTitle>
              <InfoTip content="Caminhos reais da instalação local. Nenhum deles é alterado por esta página." />
            </CardHeader>
            <CardContent className="space-y-2 pt-4">
              <PathRow label="Desktop" value={connection?.desktopPath} />
              <PathRow label="CLI" value={connection?.cliPath} />
              <PathRow label="Configuração" value={connection?.configPath} />
              <PathRow label="Banco do OpenCode" value={connection?.databasePath} />
              <PathRow label="Banco local" value={system?.databasePath} />
              <PathRow label="Dados" value={system?.dataDir} />
            </CardContent>
          </Card>

          <div className="rounded-xl border border-line/70 bg-ink/[0.015] px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-ink-muted">
              <KeyRound className="h-3.5 w-3.5 text-ink-faint" />
              Relatório seguro
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-ink-faint">
              O relatório copiado contém apenas estado técnico, versões, caminhos e erros. Nenhuma credencial, token,
              prompt ou resposta é incluído.
            </p>
            <div className="mt-2 flex items-center gap-1.5 text-[9px] text-ink-faint">
              <Clock3 className="h-3 w-3" />
              Atualizado {diagnostics.system.startedAt ? formatDateTime(new Date().toISOString()) : "agora"}
            </div>
          </div>
        </div>
      </div>

      <SectionHeading
        title="Como interpretar"
        description="Cada verificação abaixo é lida de uma fonte real. Itens opcionais não indicam falha do aplicativo."
      />
      <div className="grid gap-2 md:grid-cols-3">
        <Note
          title="Conexão"
          description="Se a API local não for encontrada, abra o OpenCode Desktop e use Redescobrir. O modo manual aceita uma URL específica."
        />
        <Note
          title="Cotas"
          description="Provedor sem endpoint ou cabeçalho de cota aparece como INDISPONÍVEL. O Cabra nunca presume 100% de disponibilidade."
        />
        <Note
          title="Plugin"
          description="O plugin é opcional e serve apenas para capturar cabeçalhos reais de rate limit. Ele nunca lê o conteúdo das mensagens."
        />
      </div>
    </div>
  );
}

function DiagStat({
  label,
  value,
  hint,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  tone: "success" | "warning" | "danger" | "neutral";
  icon: typeof Server;
}) {
  const toneClass =
    tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : tone === "danger" ? "text-danger" : "text-ink-muted";
  const topClass =
    tone === "success" ? "border-t-success" : tone === "warning" ? "border-t-warning-fill" : tone === "danger" ? "border-t-clay-fill" : "border-t-line-strong";
  return (
    <div className={cn("surface-card border-t-4 px-4 py-3.5", topClass)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[9px] font-bold uppercase tracking-[0.1em] text-ink-muted">{label}</div>
          <div className={cn("mt-1 truncate font-display text-[18px] font-extrabold tabular", toneClass)}>{value}</div>
          <div className="mt-0.5 truncate text-[9px] text-ink-faint">{hint}</div>
        </div>
        <Icon className={cn("h-4 w-4 shrink-0", toneClass)} />
      </div>
    </div>
  );
}

function Fact({ label, value, mono, wide }: { label: string; value: string; mono?: boolean; wide?: boolean }) {
  return (
    <div className={cn("min-w-0 rounded-lg border border-line/60 bg-ink/[0.012] px-2.5 py-2", wide && "sm:col-span-2")}>
      <div className="text-[8px] font-semibold uppercase tracking-[0.09em] text-ink-faint">{label}</div>
      <div className={cn("mt-0.5 break-all text-[10px] leading-relaxed text-ink-muted", mono && "font-mono")}>{value}</div>
    </div>
  );
}

function SideRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3">
      <span className="shrink-0 text-[10px] text-ink-faint">{label}</span>
      <span className={cn("min-w-0 truncate text-right text-[10px] text-ink-muted", mono && "font-mono text-[9px]")}>{value}</span>
    </div>
  );
}

function PathRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="rounded-lg border border-line/60 bg-ink/[0.012] px-2.5 py-2">
      <div className="text-[8px] font-semibold uppercase tracking-[0.09em] text-ink-faint">{label}</div>
      <div className="mt-0.5 break-all font-mono text-[9px] leading-relaxed text-ink-muted">{value ?? "não detectado"}</div>
    </div>
  );
}

function Note({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-xl border border-line/70 bg-ink/[0.015] px-3.5 py-3">
      <div className="text-[10px] font-medium text-ink-muted">{title}</div>
      <p className="mt-1 text-[10px] leading-relaxed text-ink-faint">{description}</p>
    </div>
  );
}

function DiagnosticsSkeleton() {
  return (
    <div className="space-y-5">
      <div>
        <Skeleton className="h-7 w-44" />
        <Skeleton className="mt-2 h-3 w-[440px] max-w-full" />
      </div>
      <Skeleton className="h-14 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="surface-card p-4">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="mt-3 h-5 w-20" />
            <Skeleton className="mt-2 h-2 w-28" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="surface-card p-5">
              <Skeleton className="h-3 w-40" />
              <Skeleton className="mt-4 h-24 w-full" />
            </div>
          ))}
        </div>
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="surface-card p-5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-4 h-28 w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}