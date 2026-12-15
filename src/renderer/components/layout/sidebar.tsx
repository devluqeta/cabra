import {
  Activity,
  Bell,
  Bot,
  ChartNoAxesCombined,
  Cpu,
  Gauge,
  LayoutDashboard,
  Network,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PawPrint,
  Settings,
  Stethoscope,
  X,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { Tooltip } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { StatusDot } from "@/components/common/status";
import { CabraMark } from "@/components/brand/cabra-mark";
import { useBootstrap } from "@/hooks/use-api";
import { useUiStore } from "@/store/ui";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export type NavTone = "green" | "blue" | "yellow" | "clay" | "spark";

export interface NavEntry {
  to: string;
  label: string;
  icon: LucideIcon;
  tone: NavTone;
  end?: boolean;
  badge?: "alerts";
}

/** Cada área tem um papel cromático — a identidade brasileira distribuída. */
export const PRIMARY_NAV: NavEntry[] = [
  { to: "/", label: "Painel", icon: LayoutDashboard, tone: "green", end: true },
  { to: "/providers", label: "Provedores", icon: Network, tone: "blue" },
  { to: "/models", label: "Modelos", icon: Cpu, tone: "yellow" },
  { to: "/quotas", label: "Cotas", icon: Gauge, tone: "clay" },
  { to: "/usage", label: "Uso", icon: ChartNoAxesCombined, tone: "green" },
  { to: "/activity", label: "Atividade", icon: Activity, tone: "blue" },
  { to: "/workspace", label: "Agent Workspace", icon: Bot, tone: "spark" },
  { to: "/mascots", label: "Mascotes", icon: PawPrint, tone: "yellow" },
];

export const SYSTEM_NAV: NavEntry[] = [
  { to: "/alerts", label: "Alertas", icon: Bell, tone: "clay", badge: "alerts" },
  { to: "/settings", label: "Configurações", icon: Settings, tone: "blue" },
  { to: "/diagnostics", label: "Diagnóstico", icon: Stethoscope, tone: "green" },
  { to: "/design", label: "Design System", icon: Palette, tone: "spark" },
];

export const MOBILE_NAV: NavEntry[] = [
  { to: "/", label: "Painel", icon: LayoutDashboard, tone: "green", end: true },
  { to: "/providers", label: "Provedores", icon: Network, tone: "blue" },
  { to: "/workspace", label: "Agentes", icon: Bot, tone: "spark" },
  { to: "/quotas", label: "Cotas", icon: Gauge, tone: "clay" },
  { to: "/alerts", label: "Alertas", icon: Bell, tone: "clay", badge: "alerts" },
];

const TONE_CHIP: Record<NavTone, string> = {
  green: "border-success/45 bg-success/14 text-success",
  blue: "border-info/45 bg-info/14 text-info",
  yellow: "border-warning-fill/70 bg-warning-fill/25 text-warning",
  clay: "border-clay-fill/50 bg-clay-fill/16 text-danger",
  spark: "border-spark/50 bg-spark/14 text-spark-ink",
};

const TONE_BAR: Record<NavTone, string> = {
  green: "bg-success",
  blue: "bg-info",
  yellow: "bg-warning-fill",
  clay: "bg-clay-fill",
  spark: "bg-spark",
};

function useAlertCount(): number {
  const { data } = useBootstrap();
  return data?.alertsUnread ?? 0;
}

export function Sidebar() {
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggle = useUiStore((state) => state.toggleSidebar);
  const alertsUnread = useAlertCount();
  const { data } = useBootstrap();
  const connection = data?.connection;
  const paused = data?.monitoringPaused;

  return (
    <aside
      className={cn(
        "hidden shrink-0 flex-col border-r-2 border-line bg-surface transition-[width] duration-200 lg:flex",
        collapsed ? "w-[74px]" : "w-[244px]",
      )}
    >
      <div className="drag-region flex h-[58px] shrink-0 items-center gap-2.5 border-b-2 border-line px-4">
        <CabraMark size={30} />
        {!collapsed ? (
          <div className="min-w-0">
            <div className="truncate font-display text-[14px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
              Cabra
            </div>
            <div className="truncate text-[9px] font-bold uppercase tracking-[0.14em] text-ink-faint">
              AI Control Center
            </div>
          </div>
        ) : null}
      </div>

      <nav className="scrollbar-none flex-1 overflow-y-auto px-2.5 py-4">
        <NavGroup label="Monitoramento" collapsed={collapsed}>
          {PRIMARY_NAV.map((entry) => (
            <SidebarLink key={entry.to} entry={entry} collapsed={collapsed} alertsUnread={alertsUnread} />
          ))}
        </NavGroup>
        <div className="my-4 h-0.5 rounded-full bg-line" />
        <NavGroup label="Sistema" collapsed={collapsed}>
          {SYSTEM_NAV.map((entry) => (
            <SidebarLink key={entry.to} entry={entry} collapsed={collapsed} alertsUnread={alertsUnread} />
          ))}
        </NavGroup>
      </nav>

      <div className="shrink-0 border-t-2 border-line p-2.5">
        <div className={cn("rounded-xl border-2 border-line bg-panel p-2.5", collapsed && "flex justify-center p-2")}>
          <div className={cn("flex items-center gap-2", collapsed && "flex-col gap-1.5")}>
            <StatusDot
              tone={paused ? "warning" : connection?.state === "connected" ? "success" : "danger"}
              pulse={!paused && connection?.state === "connected"}
            />
            {!collapsed ? (
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-bold text-ink-soft">
                  {paused ? "Monitoramento pausado" : connection?.state === "connected" ? "OpenCode conectado" : "OpenCode desconectado"}
                </div>
                <div className="mt-0.5 truncate text-[9px] text-ink-faint">
                  {connection?.url ? connection.url.replace(/^https?:\/\//, "") : "Buscando instância local…"}
                </div>
              </div>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={toggle}
          className={cn(
            "mt-2 flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-[10px] font-bold text-ink-faint transition-colors hover:bg-panel hover:text-ink-soft",
            collapsed && "justify-center",
          )}
          aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
        >
          {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
          {!collapsed ? <span>Recolher menu</span> : null}
        </button>
      </div>
    </aside>
  );
}

function NavGroup({
  label,
  collapsed,
  children,
}: {
  label: string;
  collapsed: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      {!collapsed ? (
        <div className="mb-1.5 px-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-ink-faint">{label}</div>
      ) : (
        <div className="mx-auto mb-2 h-0.5 w-6 rounded-full bg-line" />
      )}
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function SidebarLink({
  entry,
  collapsed,
  alertsUnread,
}: {
  entry: NavEntry;
  collapsed: boolean;
  alertsUnread: number;
}) {
  const Icon = entry.icon;
  const content = (
    <NavLink
      to={entry.to}
      end={entry.end}
      className={({ isActive }) =>
        cn(
          "group relative flex h-10 items-center gap-2.5 rounded-xl border-2 px-2 text-[12px] font-bold transition-colors",
          isActive
            ? "border-line bg-panel text-ink"
            : "border-transparent text-ink-muted hover:border-line hover:bg-panel hover:text-ink",
          collapsed && "justify-center px-0",
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              "absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition-opacity",
              TONE_BAR[entry.tone],
              isActive ? "opacity-100" : "opacity-0",
            )}
          />
          <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2", TONE_CHIP[entry.tone])}>
            <Icon className="h-[15px] w-[15px]" />
          </span>
          {!collapsed ? <span className="flex-1 truncate">{entry.label}</span> : null}
          {!collapsed && entry.badge === "alerts" && alertsUnread > 0 ? (
            <Badge variant="danger" className="min-w-[18px] justify-center px-1 py-0 text-[9px] tracking-normal">
              {alertsUnread > 99 ? "99+" : alertsUnread}
            </Badge>
          ) : null}
          {collapsed && entry.badge === "alerts" && alertsUnread > 0 ? (
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-clay-fill" />
          ) : null}
        </>
      )}
    </NavLink>
  );

  if (!collapsed) return content;
  return (
    <Tooltip content={entry.label} side="right">
      {content}
    </Tooltip>
  );
}

export function MobileNavDrawer() {
  const open = useUiStore((state) => state.mobileNavOpen);
  const setOpen = useUiStore((state) => state.setMobileNavOpen);
  const alertsUnread = useAlertCount();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <button
        type="button"
        aria-label="Fechar menu"
        className="absolute inset-0 bg-night/70"
        onClick={() => setOpen(false)}
      />
      <div className="absolute inset-y-0 left-0 flex w-[276px] flex-col border-r-2 border-line-strong bg-surface">
        <div className="flex h-[60px] items-center justify-between border-b-2 border-line px-4">
          <div className="flex items-center gap-2.5">
            <CabraMark size={30} />
            <div>
              <div className="font-display text-[14px] font-extrabold text-ink">Cabra</div>
              <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-ink-faint">AI Control Center</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="grid h-8 w-8 place-items-center rounded-lg border-2 border-transparent text-ink-faint hover:border-line hover:text-ink"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <div className="mb-2 px-2 text-[9px] font-bold uppercase tracking-[0.16em] text-ink-faint">Monitoramento</div>
          <div className="space-y-1">
            {PRIMARY_NAV.map((entry) => (
              <DrawerLink key={entry.to} entry={entry} alertsUnread={alertsUnread} onNavigate={() => setOpen(false)} />
            ))}
          </div>
          <div className="my-4 h-0.5 rounded-full bg-line" />
          <div className="mb-2 px-2 text-[9px] font-bold uppercase tracking-[0.16em] text-ink-faint">Sistema</div>
          <div className="space-y-1">
            {SYSTEM_NAV.map((entry) => (
              <DrawerLink key={entry.to} entry={entry} alertsUnread={alertsUnread} onNavigate={() => setOpen(false)} />
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}

function DrawerLink({
  entry,
  alertsUnread,
  onNavigate,
}: {
  entry: NavEntry;
  alertsUnread: number;
  onNavigate: () => void;
}) {
  const Icon = entry.icon;
  return (
    <NavLink
      to={entry.to}
      end={entry.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "flex h-11 items-center gap-3 rounded-xl border-2 px-2.5 text-[13px] font-bold",
          isActive ? "border-line bg-panel text-ink" : "border-transparent text-ink-muted hover:bg-panel hover:text-ink",
        )
      }
    >
      <span className={cn("grid h-7 w-7 place-items-center rounded-lg border-2", TONE_CHIP[entry.tone])}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="flex-1">{entry.label}</span>
      {entry.badge === "alerts" && alertsUnread > 0 ? (
        <Badge variant="danger" className="px-1.5 py-0 text-[9px]">
          {alertsUnread}
        </Badge>
      ) : null}
    </NavLink>
  );
}

export function MobileTabBar() {
  const setOpen = useUiStore((state) => state.setMobileNavOpen);
  const alertsUnread = useAlertCount();
  return (
    <nav className="flex h-[62px] shrink-0 items-stretch gap-1 border-t-2 border-line bg-surface px-1.5 pb-[env(safe-area-inset-bottom)] lg:hidden">
      {MOBILE_NAV.map((entry) => {
        const Icon = entry.icon;
        return (
          <NavLink
            key={entry.to}
            to={entry.to}
            end={entry.end}
            className={({ isActive }) =>
              cn(
                "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold",
                isActive ? TONE_CHIP[entry.tone] : "text-ink-faint",
              )
            }
          >
            <Icon className="h-[18px] w-[18px]" />
            <span className="truncate">{entry.label}</span>
            {entry.badge === "alerts" && alertsUnread > 0 ? (
              <span className="absolute right-[22%] top-1.5 h-1.5 w-1.5 rounded-full bg-clay-fill" />
            ) : null}
          </NavLink>
        );
      })}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold text-ink-faint"
      >
        <Settings className="h-[18px] w-[18px]" />
        <span>Mais</span>
      </button>
    </nav>
  );
}
