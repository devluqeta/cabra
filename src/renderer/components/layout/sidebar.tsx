import {
  Activity,
  Bell,
  Bot,
  ChartNoAxesCombined,
  Cpu,
  Gauge,
  Info,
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

export interface NavEntry {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  badge?: "alerts";
}

/*
 * A navegação tem uma única cor de destaque — o vermelho neon — aplicada ao
 * item ativo, ao indicador lateral e ao badge. O resto é preto, branco e
 * grafite: a identidade aparece em um lugar por vez, nunca em todos.
 */
export const PRIMARY_NAV: NavEntry[] = [
  { to: "/", label: "Início", icon: LayoutDashboard, end: true },
  { to: "/providers", label: "Provedores", icon: Network },
  { to: "/models", label: "Modelos", icon: Cpu },
  { to: "/quotas", label: "Cotas", icon: Gauge },
  { to: "/usage", label: "Uso", icon: ChartNoAxesCombined },
  { to: "/activity", label: "Atividade", icon: Activity },
  { to: "/workspace", label: "Agent Workspace", icon: Bot },
  { to: "/mascots", label: "Mascotes", icon: PawPrint },
];

export const SYSTEM_NAV: NavEntry[] = [
  { to: "/alerts", label: "Alertas", icon: Bell, badge: "alerts" },
  { to: "/settings", label: "Configurações", icon: Settings },
  { to: "/diagnostics", label: "Diagnóstico", icon: Stethoscope },
  { to: "/design", label: "Design System", icon: Palette },
  { to: "/about", label: "Sobre", icon: Info },
];

export const MOBILE_NAV: NavEntry[] = [
  { to: "/", label: "Início", icon: LayoutDashboard, end: true },
  { to: "/providers", label: "Provedores", icon: Network },
  { to: "/workspace", label: "Agentes", icon: Bot },
  { to: "/quotas", label: "Cotas", icon: Gauge },
  { to: "/alerts", label: "Alertas", icon: Bell, badge: "alerts" },
];

const LINK_BASE =
  "group relative flex h-10 items-center gap-2.5 rounded-xl px-2 text-[12px] font-bold transition-colors";

const LINK_IDLE = "text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-ink";

const LINK_ACTIVE = "bg-white/[0.07] text-sidebar-ink";

const CHIP_BASE = "grid h-7 w-7 shrink-0 place-items-center rounded-lg transition-colors";

const CHIP_IDLE = "bg-white/[0.04] text-sidebar-muted group-hover:bg-white/[0.08] group-hover:text-sidebar-ink";

const CHIP_ACTIVE = "bg-sidebar-active text-white shadow-[0_0_0_3px_var(--cabra-glow)]";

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
        "hidden shrink-0 flex-col border-r border-sidebar-line bg-sidebar transition-[width] duration-200 lg:flex",
        collapsed ? "w-[76px]" : "w-[248px]",
      )}
    >
      <div className="drag-region flex h-[62px] shrink-0 items-center gap-2.5 border-b border-sidebar-line px-4">
        <CabraMark size={30} />
        {!collapsed ? (
          <div className="min-w-0">
            <div className="truncate font-display text-[15px] font-extrabold leading-tight tracking-[-0.03em] text-sidebar-ink">
              Cabra
            </div>
            <div className="truncate text-[9px] font-bold uppercase tracking-[0.16em] text-sidebar-faint">
              Red Neon AI Control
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
        <div className="my-4 h-px bg-sidebar-line" />
        <NavGroup label="Sistema" collapsed={collapsed}>
          {SYSTEM_NAV.map((entry) => (
            <SidebarLink key={entry.to} entry={entry} collapsed={collapsed} alertsUnread={alertsUnread} />
          ))}
        </NavGroup>
      </nav>

      <div className="shrink-0 border-t border-sidebar-line p-2.5">
        <div
          className={cn(
            "rounded-xl border border-sidebar-line bg-white/[0.03] p-2.5",
            collapsed && "flex justify-center p-2",
          )}
        >
          <div className={cn("flex items-center gap-2", collapsed && "flex-col gap-1.5")}>
            <StatusDot
              tone={paused ? "warning" : connection?.state === "connected" ? "success" : "danger"}
              pulse={!paused && connection?.state === "connected"}
            />
            {!collapsed ? (
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-bold text-sidebar-muted">
                  {paused
                    ? "Monitoramento pausado"
                    : connection?.state === "connected"
                      ? "OpenCode conectado"
                      : "OpenCode desconectado"}
                </div>
                <div className="mt-0.5 truncate text-[9px] text-sidebar-faint">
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
            "mt-2 flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-[10px] font-bold text-sidebar-faint transition-colors hover:bg-sidebar-hover hover:text-sidebar-muted",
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
        <div className="mb-1.5 px-2.5 text-[9px] font-bold uppercase tracking-[0.18em] text-sidebar-faint">
          {label}
        </div>
      ) : (
        <div className="mx-auto mb-2 h-px w-6 rounded-full bg-sidebar-line" />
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
        cn(LINK_BASE, isActive ? LINK_ACTIVE : LINK_IDLE, collapsed && "justify-center px-0")
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              "nav-indicator absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-sidebar-active",
              isActive ? "opacity-100 shadow-[0_0_12px_2px_var(--cabra-glow)]" : "opacity-0",
            )}
            aria-hidden
          />
          <span className={cn(CHIP_BASE, isActive ? CHIP_ACTIVE : CHIP_IDLE)}>
            <Icon className="h-[15px] w-[15px]" />
          </span>
          {!collapsed ? <span className="flex-1 truncate">{entry.label}</span> : null}
          {!collapsed && entry.badge === "alerts" && alertsUnread > 0 ? (
            <Badge variant="accent" className="min-w-[18px] justify-center px-1 py-0 text-[9px] tracking-normal">
              {alertsUnread > 99 ? "99+" : alertsUnread}
            </Badge>
          ) : null}
          {collapsed && entry.badge === "alerts" && alertsUnread > 0 ? (
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-sidebar-active" />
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
        className="absolute inset-0 bg-night/75"
        onClick={() => setOpen(false)}
      />
      <div className="absolute inset-y-0 left-0 flex w-[280px] flex-col border-r border-sidebar-line bg-sidebar">
        <div className="flex h-[62px] items-center justify-between border-b border-sidebar-line px-4">
          <div className="flex items-center gap-2.5">
            <CabraMark size={30} />
            <div>
              <div className="font-display text-[15px] font-extrabold text-sidebar-ink">Cabra</div>
              <div className="text-[9px] font-bold uppercase tracking-[0.16em] text-sidebar-faint">
                Red Neon AI Control
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="grid h-8 w-8 place-items-center rounded-lg border border-transparent text-sidebar-faint transition-colors hover:bg-sidebar-hover hover:text-sidebar-ink"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="scrollbar-none flex-1 overflow-y-auto px-3 py-4">
          <div className="mb-2 px-2 text-[9px] font-bold uppercase tracking-[0.18em] text-sidebar-faint">
            Monitoramento
          </div>
          <div className="space-y-1">
            {PRIMARY_NAV.map((entry) => (
              <DrawerLink key={entry.to} entry={entry} alertsUnread={alertsUnread} onNavigate={() => setOpen(false)} />
            ))}
          </div>
          <div className="my-4 h-px bg-sidebar-line" />
          <div className="mb-2 px-2 text-[9px] font-bold uppercase tracking-[0.18em] text-sidebar-faint">Sistema</div>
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
        cn("flex h-11 items-center gap-3 rounded-xl px-2.5 text-[13px] font-bold", isActive ? LINK_ACTIVE : LINK_IDLE)
      }
    >
      {({ isActive }) => (
        <>
          <span className={cn(CHIP_BASE, isActive ? CHIP_ACTIVE : CHIP_IDLE)}>
            <Icon className="h-4 w-4" />
          </span>
          <span className="flex-1">{entry.label}</span>
          {entry.badge === "alerts" && alertsUnread > 0 ? (
            <Badge variant="accent" className="px-1.5 py-0 text-[9px]">
              {alertsUnread}
            </Badge>
          ) : null}
        </>
      )}
    </NavLink>
  );
}

export function MobileTabBar() {
  const setOpen = useUiStore((state) => state.setMobileNavOpen);
  const alertsUnread = useAlertCount();
  return (
    <nav className="flex h-[62px] shrink-0 items-stretch gap-1 border-t border-sidebar-line bg-sidebar px-1.5 pb-[env(safe-area-inset-bottom)] lg:hidden">
      {MOBILE_NAV.map((entry) => {
        const Icon = entry.icon;
        return (
          <NavLink
            key={entry.to}
            to={entry.to}
            end={entry.end}
            className={({ isActive }) =>
              cn(
                "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold transition-colors",
                isActive ? "text-sidebar-active" : "text-sidebar-faint",
              )
            }
          >
            <Icon className="h-[18px] w-[18px]" />
            <span className="truncate">{entry.label}</span>
            {entry.badge === "alerts" && alertsUnread > 0 ? (
              <span className="absolute right-[22%] top-1.5 h-1.5 w-1.5 rounded-full bg-sidebar-active" />
            ) : null}
          </NavLink>
        );
      })}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold text-sidebar-faint"
      >
        <Settings className="h-[18px] w-[18px]" />
        <span>Mais</span>
      </button>
    </nav>
  );
}
