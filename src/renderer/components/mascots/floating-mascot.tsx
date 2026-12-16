import { useCallback, useEffect, useRef, useState } from "react";
import { GripVertical, Settings2, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Mascot } from "@/components/mascots/mascots";
import { useBootstrap, useWorkspace } from "@/hooks/use-api";
import { useUiStore } from "@/store/ui";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";
import { cn } from "@/lib/utils";
import type { MascotState } from "@shared/types";

import { useAppearanceStore } from "@/store/appearance";

const SIZE_PX: Record<"sm" | "md" | "lg", number> = { sm: 64, md: 88, lg: 128 };

export function FloatingMascot() {
  const { data } = useBootstrap();
  const workspace = useWorkspace();
  const live = useUiStore((state) => state.liveUsage);
  const appearanceVisible = useAppearanceStore((state) => state.mascotVisible);
  const queryClient = useQueryClient();
  const mascots = data?.settings.mascots;
  const [dragging, setDragging] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: mascots?.position.x ?? 32, y: mascots?.position.y ?? 32 });
  const dragOffset = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (mascots?.position) setPos({ x: mascots.position.x, y: mascots.position.y });
  }, [mascots?.position.x, mascots?.position.y]);

  const persist = useCallback(
    async (next: { x: number; y: number }) => {
      try {
        await api.updateSettings({ mascots: { position: next } });
        await queryClient.invalidateQueries({ queryKey: qk.bootstrap });
      } catch {
        // non-critical; position falls back to defaults on next launch
      }
    },
    [queryClient],
  );

  if (!mascots || !mascots.enabled || !mascots.floating || mascots.hidden || !appearanceVisible) return null;

  const state = resolveState({
    liveRunning: live?.state === "running",
    activeAgents: workspace.data?.counts.active ?? 0,
    paused: data?.monitoringPaused ?? false,
    error: data?.connection.state === "error",
  });
  const size = SIZE_PX[mascots.size];

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("[data-mascot-control]")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragOffset.current = { x: event.clientX, y: event.clientY };
    setDragging(true);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragOffset.current) return;
    const nextX = Math.max(8, Math.min(window.innerWidth - size - 8, window.innerWidth - event.clientX));
    const nextY = Math.max(8, Math.min(window.innerHeight - size - 8, window.innerHeight - event.clientY));
    setPos({ x: nextX, y: nextY });
  }

  function onPointerUp() {
    if (!dragOffset.current) return;
    dragOffset.current = null;
    setDragging(false);
    void persist(pos);
  }

  return (
    <div
      className="group fixed z-[60] touch-none"
      style={{ right: pos.x, bottom: pos.y, opacity: mascots.opacity / 100 }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      role="button"
      aria-label="Mascote flutuante — arraste para mover"
    >
      <div
        className={cn(
          "rounded-2xl border border-line bg-elevated p-2 shadow-[0_16px_40px_-22px_rgba(0,0,0,0.5)] transition-colors",
          dragging ? "cursor-grabbing" : "cursor-grab",
        )}
      >
        <Mascot id={mascots.primary} state={state} size={size} animate={mascots.animations} />
        <div
          data-mascot-control
          className="absolute -right-1.5 -top-1.5 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100"
        >
          <Link
            to="/mascots"
            onClick={(event) => event.stopPropagation()}
            className="grid h-6 w-6 place-items-center rounded-full border border-line-strong bg-elevated text-ink-muted hover:text-ink"
            aria-label="Configurar mascote"
          >
            <Settings2 className="h-3 w-3" />
          </Link>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              void api.updateSettings({ mascots: { hidden: true } }).then(() => queryClient.invalidateQueries({ queryKey: qk.bootstrap }));
            }}
            className="grid h-6 w-6 place-items-center rounded-full border border-line-strong bg-elevated text-ink-muted hover:text-danger"
            aria-label="Ocultar mascote"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
        <span className="pointer-events-none absolute -left-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full border border-line bg-elevated text-ink-faint opacity-0 transition-opacity group-hover:opacity-100">
          <GripVertical className="h-2.5 w-2.5" />
        </span>
      </div>
    </div>
  );
}

function resolveState(input: {
  liveRunning: boolean;
  activeAgents: number;
  paused: boolean;
  error: boolean;
}): MascotState {
  if (input.liveRunning || input.activeAgents > 0) return "working";
  if (input.error) return "error";
  if (input.paused) return "sleeping";
  return "idle";
}