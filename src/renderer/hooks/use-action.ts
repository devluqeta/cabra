import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { ActionResult, CredentialTestResult, ExportResult } from "@shared/types";
import { useUiStore } from "@/store/ui";
import { errorMessage } from "@/lib/utils";

type Outcome = ActionResult | CredentialTestResult | ExportResult | void | unknown;

interface RunOptions {
  invalidate?: boolean;
  successTitle?: string;
  silentSuccess?: boolean;
}

export function isOutcome(value: unknown): value is ActionResult {
  return Boolean(
    value &&
      typeof value === "object" &&
      "ok" in value &&
      typeof (value as { ok?: unknown }).ok === "boolean" &&
      "message" in value,
  );
}

export function useAsyncAction() {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const run = useCallback(
    async <T,>(key: string, task: () => Promise<T>, options: RunOptions = {}): Promise<T | null> => {
      setPendingKey(key);
      try {
        const result = (await task()) as Outcome;
        if (isOutcome(result)) {
          if (!result.ok) {
            pushToast({ kind: "error", title: result.message || "Não foi possível concluir a operação." });
            return result as T;
          }
          if (!options.silentSuccess) {
            pushToast({
              kind: "success",
              title: options.successTitle ?? result.message ?? "Operação concluída.",
              message: options.successTitle ? result.message : undefined,
            });
          }
        } else if (options.successTitle && !options.silentSuccess) {
          pushToast({ kind: "success", title: options.successTitle });
        }
        if (options.invalidate !== false) {
          void queryClient.invalidateQueries();
        }
        return result as T;
      } catch (error) {
        pushToast({ kind: "error", title: "Não foi possível concluir", message: errorMessage(error) });
        return null;
      } finally {
        setPendingKey(null);
      }
    },
    [pushToast, queryClient],
  );

  return { run, pendingKey, busy: pendingKey !== null };
}
