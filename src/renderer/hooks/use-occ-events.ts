import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { AppEvent, BootstrapData } from "@shared/types";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";
import { useUiStore } from "@/store/ui";

export function useOccEvents(): void {
  const queryClient = useQueryClient();
  const bump = useUiStore((state) => state.bump);
  const setLiveUsage = useUiStore((state) => state.setLiveUsage);
  const pushToast = useUiStore((state) => state.pushToast);
  const lastInvalidate = useRef(0);
  const trailing = useRef<number | null>(null);

  useEffect(() => {
    const invalidate = () => {
      const wait = 1400 - (Date.now() - lastInvalidate.current);
      if (wait <= 0) {
        lastInvalidate.current = Date.now();
        void queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] !== "bootstrap",
        });
        return;
      }
      if (trailing.current !== null) return;
      trailing.current = window.setTimeout(() => {
        trailing.current = null;
        lastInvalidate.current = Date.now();
        void queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] !== "bootstrap",
        });
      }, wait);
    };

    const patchBootstrap = (patch: Partial<BootstrapData>) => {
      queryClient.setQueryData<BootstrapData>(qk.bootstrap, (previous) =>
        previous ? { ...previous, ...patch } : previous,
      );
    };

    const unsubscribe = api.onEvent((event: AppEvent) => {
      bump(event.at);
      if (event.live) setLiveUsage(event.live);
      switch (event.type) {
        case "data-changed":
          invalidate();
          break;
        case "connection":
          if (event.connection) patchBootstrap({ connection: event.connection });
          void queryClient.invalidateQueries({ queryKey: qk.providers });
          break;
        case "sync":
          if (event.sync) patchBootstrap({ sync: event.sync });
          break;
        case "plugin":
          if (event.plugin) patchBootstrap({ plugin: event.plugin });
          void queryClient.invalidateQueries({ queryKey: qk.diagnostics });
          break;
        case "alert":
          if (event.alert) {
            pushToast({
              kind: event.alert.severity === "info" ? "info" : event.alert.severity,
              title: event.alert.title,
              message: event.alert.message,
            });
            void queryClient.invalidateQueries({ queryKey: qk.alerts });
            void queryClient.invalidateQueries({ queryKey: qk.dashboard("today") });
            void queryClient.invalidateQueries({ queryKey: qk.dashboard("24h") });
            void queryClient.invalidateQueries({ queryKey: qk.quotas });
            void queryClient.invalidateQueries({ queryKey: qk.providers });
          }
          break;
        case "live":
          invalidate();
          break;
        case "toast":
          if (event.toast) {
            pushToast({
              kind: event.toast.kind,
              title: event.toast.title,
              message: event.toast.message,
            });
          }
          break;
        case "credential-notice":
          if (event.credentialNotice) patchBootstrap({ credentialNotice: event.credentialNotice });
          break;
        default:
          break;
      }
    });

    return () => {
      unsubscribe();
      if (trailing.current !== null) {
        window.clearTimeout(trailing.current);
        trailing.current = null;
      }
    };
  }, [bump, pushToast, queryClient, setLiveUsage]);
}
