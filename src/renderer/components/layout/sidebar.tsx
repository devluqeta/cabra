import {
  Activity,
  Bell,
  Bot,
  Boxes,
  Cat,
  ChartNoAxesColumn,
  Cpu,
  Gauge,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Stethoscope,
  X,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { Tooltip } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { StatusDot } from "@/components/common/status";
import { useBootstrap } from "@/hooks/use-api";
import { useUiStore } from "@/store/ui";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export interface NavEntry {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  badge?: "alerts";
}

export const PRIMARY_NAV: NavEntry[] = [
  { to: "/", label: "Painel", icon: LayoutDashboard, end: true },
  { to: "/providers", label: "Provedores", icon: Boxes },
  { to: "/models", label: "Modelos", icon: Cpu },
  { to: "/quotas", label: "Cotas", icon: Gauge },
  { to: "/usage", label: "Uso", icon: ChartNoAxesColumn },
  { to: "/activity", label: "Atividade", icon: Activity },
  { to: "/workspace", label: "Agent Workspace", icon: Bot },
  { to: "/mascots", label: "Mascotes", icon: Cat },
];

export const SYSTEM_NAV: NavEntry[] = [
  { to: "/alerts", label: "Alertas", icon: Bell, badge: "alerts" },
  { to: "/settings", label: "Configurações", icon: Settings },
  { to: "/diagnostics", label: "Diagnóstico", icon: Stethoscope },
];

export const MOBILE_NAV: NavEntry[] = [
  { to: "/", label: "Painel", icon: LayoutDashboard, end: true },
  { to: "/providers", label: "Provedores", icon: Boxes },
  { to: "/workspace", label: "Agentes", icon: Bot },
  { to: "/quotas", label: "Cotas", icon: Gauge },
  { to: "/alerts", label: "Alertas", icon: Bell, badge: "alerts" },
];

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
        "hidden shrink-0 flex-col border-r border-line/80 bg-[#080a0e]/85 transition-[width] duration-200 lg:flex",
        collapsed ? "w-[70px]" : "w-[238px]",
      )}
    >
      <div className="drag-region flex h-[46px] shrink-0 items-center gap-2.5 border-b border-line/60 px-4">
        <img src="./icon.png" alt="" className="h-[22px] w-[22px] shrink-0 rounded-[6px]" draggable={false} />
        {!collapsed ? (
          <div className="min-w-0">
            <div className="truncate font-display text-[11px] font-semibold leading-tight tracking-[-0.01em] text-ink">
              OpenCode
            </div>
            <div className="truncate text-[9px] uppercase tracking-[0.14em] text-ink-faint">Control Center</div>
          </div>
        ) : null}
      </div>

      <nav className="scrollbar-none flex-1 overflow-y-auto px-2.5 py-4">
        <NavGroup label="Monitoramento" collapsed={collapsed}>
          {PRIMARY_NAV.map((entry) => (
            <SidebarLink key={entry.to} entry={entry} collapsed={collapsed} alertsUnread={alertsUnread} />
          ))}
        </NavGroup>
        <div className="my-4 h-px bg-line/70" />
        <NavGroup label="Sistema" collapsed={collapsed}>
          {SYSTEM_NAV.map((entry) => (
            <SidebarLink key={entry.to} entry={entry} collapsed={collapsed} alertsUnread={alertsUnread} />
          ))}
        </NavGroup>
      </nav>

      <div className="shrink-0 border-t border-line/70 p-2.5">
        <div className={cn("rounded-[10px] border border-line bg-white/[0.02] p-2.5", collapsed && "flex justify-center p-2")}>
          <div className={cn("flex items-center gap-2", collapsed && "flex-col gap-1.5")}>
            <StatusDot
              tone={paused ? "warning" : connection?.state === "connected" ? "success" : "danger"}
              pulse={!paused && connection?.state === "connected"}
            />
            {!collapsed ? (
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-medium text-ink-soft">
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
            "mt-2 flex h-8 w-full items-center gap-2 rounded-[8px] px-2.5 text-[10px] text-ink-faint transition-colors hover:bg-white/[0.04] hover:text-ink-soft",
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
        <div className="mb-1.5 px-2.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-ink-faint/80">{label}</div>
      ) : (
        <div className="mx-auto mb-2 h-px w-6 bg-line" />
      )}
      <div className="space-y-0.5">{children}</div>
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
          "group relative flex h-9 items-center gap-2.5 rounded-[8px] px-2.5 text-[12px] font-medium transition-colors",
          isActive
            ? "bg-accent/[0.11] text-ink"
            : "text-ink-muted hover:bg-white/[0.04] hover:text-ink-soft",
          collapsed && "justify-center px-0",
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              "absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-r-full bg-accent transition-opacity",
              isActive ? "opacity-100" : "opacity-0",
            )}
          />
          <Icon className={cn("h-[15px] w-[15px] shrink-0", isActive ? "text-accent-soft" : "text-current")} />
          {!collapsed ? <span className="flex-1 truncate">{entry.label}</span> : null}
          {!collapsed && entry.badge === "alerts" && alertsUnread > 0 ? (
            <Badge variant="danger" className="min-w-[18px] justify-center px-1 py-0 text-[9px] tracking-normal">
              {alertsUnread > 99 ? "99+" : alertsUnread}
            </Badge>
          ) : null}
          {collapsed && entry.badge === "alerts" && alertsUnread > 0 ? (
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-danger" />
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
        className="absolute inset-0 bg-[#040508]/75 backdrop-blur-sm"
        onClick={() => setOpen(false)}
      />
      <div className="absolute inset-y-0 left-0 flex w-[272px] flex-col border-r border-line-strong bg-[#0a0c11] shadow-2xl">
        <div className="flex h-[52px] items-center justify-between border-b border-line px-4">
          <div className="flex items-center gap-2.5">
            <img src="./icon.png" alt="" className="h-6 w-6 rounded-[7px]" draggable={false} />
            <div>
              <div className="font-display text-[12px] font-semibold text-ink">OpenCode</div>
              <div className="text-[9px] uppercase tracking-[0.14em] text-ink-faint">Control Center</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="grid h-8 w-8 place-items-center rounded-md text-ink-faint hover:bg-white/[0.05] hover:text-ink"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <div className="mb-1.5 px-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-ink-faint">Monitoramento</div>
          <div className="space-y-0.5">
            {PRIMARY_NAV.map((entry) => (
              <DrawerLink key={entry.to} entry={entry} alertsUnread={alertsUnread} onNavigate={() => setOpen(false)} />
            ))}
          </div>
          <div className="my-4 h-px bg-line" />
          <div className="mb-1.5 px-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-ink-faint">Sistema</div>
          <div className="space-y-0.5">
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
          "flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium",
          isActive ? "bg-accent/[0.12] text-ink" : "text-ink-muted hover:bg-white/[0.04] hover:text-ink-soft",
        )
      }
    >
      <Icon className="h-4 w-4" />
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
    <nav className="flex h-[58px] shrink-0 items-stretch border-t border-line bg-[#080a0e]/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      {MOBILE_NAV.map((entry) => {
        const Icon = entry.icon;
        return (
          <NavLink
            key={entry.to}
            to={entry.to}
            end={entry.end}
            className={({ isActive }) =>
              cn(
                "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[9px] font-medium",
                isActive ? "text-accent-soft" : "text-ink-faint",
              )
            }
          >
            <Icon className="h-[17px] w-[17px]" />
            <span className="truncate">{entry.label}</span>
            {entry.badge === "alerts" && alertsUnread > 0 ? (
              <span className="absolute right-[22%] top-1.5 h-1.5 w-1.5 rounded-full bg-danger" />
            ) : null}
          </NavLink>
        );
      })}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[9px] font-medium text-ink-faint"
      >
        <Settings className="h-[17px] w-[17px]" />
        <span>Mais</span>
      </button>
    </nav>
  );
}
