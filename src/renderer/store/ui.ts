import { create } from "zustand";
import type { ActivityKind, LiveUsage, Period } from "@shared/types";

export interface ToastItem {
  id: string;
  kind: "info" | "success" | "warning" | "error";
  title: string;
  message?: string;
}

interface UiState {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  period: Period;
  setPeriod: (period: Period) => void;
  customFrom: string;
  customTo: string;
  setCustomRange: (from: string, to: string) => void;
  activityDisplayPaused: boolean;
  setActivityDisplayPaused: (paused: boolean) => void;
  activityKind: ActivityKind | "all";
  setActivityKind: (kind: ActivityKind | "all") => void;
  lastEventAt: string | null;
  liveUsage: LiveUsage | null;
  revision: number;
  setLastEventAt: (at: string) => void;
  setLiveUsage: (live: LiveUsage | null) => void;
  bump: (at: string) => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: false,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  mobileNavOpen: false,
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  period: "today",
  setPeriod: (period) => set({ period }),
  customFrom: "",
  customTo: "",
  setCustomRange: (customFrom, customTo) => set({ customFrom, customTo }),
  activityDisplayPaused: false,
  setActivityDisplayPaused: (activityDisplayPaused) => set({ activityDisplayPaused }),
  activityKind: "all",
  setActivityKind: (activityKind) => set({ activityKind }),
  lastEventAt: null,
  liveUsage: null,
  revision: 0,
  setLastEventAt: (lastEventAt) => set({ lastEventAt }),
  setLiveUsage: (liveUsage) => set({ liveUsage }),
  bump: (at) =>
    set((state) => ({
      lastEventAt: at,
      revision: state.revision + 1,
    })),
  toasts: [],
  pushToast: (toast) =>
    set((state) => ({
      toasts: [
        ...state.toasts.slice(-3),
        { ...toast, id: `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` },
      ],
    })),
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}));
