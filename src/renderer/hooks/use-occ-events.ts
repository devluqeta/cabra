import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { AppEvent, BootstrapData } from "@shared/types";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";
import { useUiStore } from "@/store/ui";
import { alertSourcePath } from "@shared/semantics";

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
          invalidate();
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
            const sourcePath = alertSourcePath(event.alert);
            pushToast({
              kind: event.alert.severity,
              title: event.alert.title,
              message: event.alert.message,
              dedupKey: event.alert.occurrenceKey,
              action: sourcePath ? { label: "Ver origem", to: sourcePath } : { label: "Abrir alertas", to: "/alerts" },
              durationMs: event.alert.severity === "error" ? 10_000 : 6_500,
            });
            queryClient.setQueryData<BootstrapData>(qk.bootstrap, (previous) =>
              previous ? { ...previous, alertsUnread: previous.alertsUnread + 1 } : previous,
            );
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
              dedupKey: `${event.toast.kind}|${event.toast.title}|${event.toast.message ?? ""}`,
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
