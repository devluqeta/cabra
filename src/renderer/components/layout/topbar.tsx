import {
  Bell,
  KeyRound,
  Menu,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { StatusDot } from "@/components/common/status";
import { CabraMark } from "@/components/brand/cabra-mark";
import { ThemeToggle } from "@/themes/theme-provider";
import { useAlerts, useBootstrap } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { useNow } from "@/hooks/use-now";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/store/ui";
import { formatRelative } from "@/lib/format";

const TITLES: Array<{ match: (path: string) => boolean; title: string }> = [
  { match: (path) => path === "/", title: "Início" },
  { match: (path) => path.startsWith("/providers/"), title: "Detalhe do provedor" },
  { match: (path) => path.startsWith("/providers"), title: "Provedores" },
  { match: (path) => path.startsWith("/models/"), title: "Detalhe do modelo" },
  { match: (path) => path.startsWith("/models"), title: "Modelos" },
  { match: (path) => path.startsWith("/quotas"), title: "Cotas" },
  { match: (path) => path.startsWith("/usage"), title: "Uso" },
  { match: (path) => path.startsWith("/activity"), title: "Atividade" },
  { match: (path) => path.startsWith("/workspace"), title: "Agent Workspace" },
  { match: (path) => path.startsWith("/mascots"), title: "Mascotes" },
  { match: (path) => path.startsWith("/alerts"), title: "Alertas" },
  { match: (path) => path.startsWith("/settings"), title: "Configurações" },
  { match: (path) => path.startsWith("/diagnostics"), title: "Diagnóstico" },
  { match: (path) => path.startsWith("/design"), title: "Design System" },
  { match: (path) => path.startsWith("/about"), title: "Sobre" },
];

function pageTitle(path: string): string {
  return TITLES.find((item) => item.match(path))?.title ?? "Cabra";
}

const CHIP = "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[10px] font-bold transition-colors";

export function TopBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const now = useNow(1000);
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);
  const { data } = useBootstrap();
  const { data: alerts } = useAlerts();
  const { run, pendingKey } = useAsyncAction();

  const connection = data?.connection;
  const sync = data?.sync;
  const paused = data?.monitoringPaused ?? false;
  const connected = connection?.state === "connected";
  const alertsUnread = (alerts ?? []).filter((alert) => !alert.read && !alert.dismissed).length;
  const clock = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(now));
  const date = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    day: "2-digit",
    month: "short",
  })
    .format(new Date(now))
    .replace(".", "");

  async function togglePause() {
    const result = await run("pause", () => api.setMonitoringPaused(!paused));
    if (result) {
      await queryClient.invalidateQueries({ queryKey: qk.bootstrap });
      await queryClient.invalidateQueries();
    }
  }

  async function syncNow() {
    await run("sync", () => api.syncNow());
  }

  async function syncAndImport() {
    const result = await run("import", () => api.syncFromOpenCode());
    if (result) {
      await queryClient.invalidateQueries({ queryKey: qk.bootstrap });
    }
  }

  return (
    <header className="z-20 shrink-0">
      <div className="drag-region flex h-[52px] items-center justify-between gap-4 border-b border-line bg-surface px-3 pr-[148px] sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Abrir menu"
            className="no-drag grid h-8 w-8 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-panel hover:text-ink lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <span className="lg:hidden">
            <CabraMark size={22} />
          </span>
          <span className="hidden text-[10px] font-bold uppercase tracking-[0.16em] text-accent sm:inline">Cabra</span>
          <span className="hidden text-ink-faint/50 sm:inline">/</span>
          <span className="truncate font-display text-[13px] font-extrabold tracking-[-0.01em] text-ink">
            {pageTitle(location.pathname)}
          </span>
        </div>
        <div className="no-drag flex items-center gap-3 text-[10px] text-ink-faint">
          <span className="hidden capitalize sm:inline">{date}</span>
          <span className="hidden text-ink-faint/50 sm:inline">·</span>
          <span className="tabular text-ink-muted">{clock}</span>
        </div>
      </div>

      <div className="no-drag flex h-[56px] items-center justify-between gap-3 border-b border-line bg-panel px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Tooltip
            content={
              connection ? (
                <div className="space-y-0.5">
                  <div>{connection.url ?? "Endereço não descoberto"}</div>
                  <div>Versão: {connection.version ?? "não informada"}</div>
                  <div>Eventos: {connection.eventStream}</div>
                  <div>Autenticação: {connection.authSource}</div>
                </div>
              ) : (
                "Verificando conexão local…"
              )
            }
          >
            <button
              type="button"
              onClick={() => navigate("/diagnostics")}
              className={cn(
                CHIP,
                "shrink-0",
                paused
                  ? "border-warning/35 bg-warning/10 text-warning hover:bg-warning/16"
                  : connected
                    ? "border-accent/35 bg-accent/10 text-accent hover:bg-accent/16"
                    : "border-clay-fill/35 bg-clay-fill/10 text-danger hover:bg-clay-fill/16",
              )}
            >
              <StatusDot tone={paused ? "warning" : connected ? "success" : "danger"} pulse={!paused && connected} />
              <span className="hidden max-w-[150px] truncate sm:inline sm:max-w-none">
                {paused ? "Monitoramento pausado" : connected ? "OpenCode conectado" : "OpenCode desconectado"}
              </span>
            </button>
          </Tooltip>

          <Tooltip
            content={
              connection?.lastEventAt
                ? `Último evento recebido em ${formatRelative(connection.lastEventAt)}.`
                : "O canal de eventos em tempo real ainda não recebeu dados."
            }
          >
            <span
              className={cn(
                CHIP,
                "hidden border-line bg-surface md:inline-flex",
                connection?.eventStream === "connected" ? "text-ink-muted" : "text-ink-faint",
              )}
            >
              {connection?.eventStream === "connected" ? (
                <Wifi className="h-3 w-3 text-accent" />
              ) : connection?.eventStream === "disabled" ? (
                <WifiOff className="h-3 w-3" />
              ) : (
                <RefreshCw className="h-3 w-3 animate-spin text-warning" />
              )}
              SSE{" "}
              {connection?.eventStream === "connected"
                ? "ao vivo"
                : connection?.eventStream === "disabled"
                  ? "desativado"
                  : "reconectando"}
            </span>
          </Tooltip>

          {sync?.running ? (
            <span className={cn(CHIP, "hidden border-accent/35 bg-accent/10 text-accent lg:inline-flex")}>
              <RefreshCw className="h-3 w-3 animate-spin" />
              {sync.phase || "Sincronizando"}
            </span>
          ) : null}
          {sync?.lastError ? (
            <Tooltip content={sync.lastError}>
              <span className={cn(CHIP, "hidden border-clay-fill/35 bg-clay-fill/10 text-danger lg:inline-flex")}>
                <ShieldAlert className="h-3 w-3" />
                Falha na sincronização
              </span>
            </Tooltip>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Tooltip content={paused ? "Retomar coleta de dados" : "Pausar coleta sem fechar o app"}>
            <Button
              variant={paused ? "primary" : "ghost"}
              size="sm"
              onClick={() => void togglePause()}
              loading={pendingKey === "pause"}
              aria-label={paused ? "Retomar monitoramento" : "Pausar monitoramento"}
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{paused ? "Retomar" : "Pausar"}</span>
            </Button>
          </Tooltip>
          <Tooltip
            content={
              paused
                ? "Retome o monitoramento para sincronizar"
                : "Detectar provedores, credenciais novas, modelos e cotas do OpenCode"
            }
          >
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void syncAndImport()}
              loading={pendingKey === "import"}
              disabled={paused}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Atualizar e importar</span>
              <span className="hidden sm:inline lg:hidden">Importar</span>
            </Button>
          </Tooltip>
          <Tooltip content={paused ? "Retome o monitoramento para sincronizar" : "Consultar todas as fontes agora"}>
            <Button variant="ghost" size="sm" onClick={() => void syncNow()} loading={pendingKey === "sync"} disabled={paused}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sincronizar</span>
            </Button>
          </Tooltip>
          <div className="mx-1 h-5 w-px bg-line" />
          <ThemeToggle compact />
          <div className="mx-1 h-5 w-px bg-line" />
          <Link
            to="/alerts"
            aria-label="Alertas"
            className="relative grid h-9 w-9 place-items-center rounded-xl border border-transparent text-ink-muted transition-colors hover:border-line hover:bg-surface hover:text-ink"
          >
            <Bell className="h-4 w-4" />
            {alertsUnread > 0 ? (
              <Badge
                variant="accent"
                className="absolute -right-0.5 -top-0.5 min-w-[16px] justify-center px-1 py-0 text-[8px] leading-4 tracking-normal"
              >
                {alertsUnread > 99 ? "99+" : alertsUnread}
              </Badge>
            ) : null}
          </Link>
        </div>
      </div>
    </header>
  );
}
