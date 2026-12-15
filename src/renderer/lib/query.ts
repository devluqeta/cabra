import { QueryClient } from "@tanstack/react-query";
import type { ActivityQuery, ModelListQuery, Period, UsageQuery } from "@shared/types";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});

export const qk = {
  bootstrap: ["bootstrap"] as const,
  dashboard: (period: Period) => ["dashboard", period] as const,
  providers: ["providers"] as const,
  provider: (providerID: string, period: Period) => ["provider", providerID, period] as const,
  models: (query: ModelListQuery) => ["models", query] as const,
  model: (providerID: string, modelID: string, period: Period) =>
    ["model", providerID, modelID, period] as const,
  quotas: ["quotas"] as const,
  usage: (query: UsageQuery) => ["usage", query] as const,
  activity: (query: ActivityQuery) => ["activity", query] as const,
  alerts: ["alerts"] as const,
  settings: ["settings"] as const,
  plugin: ["plugin"] as const,
  diagnostics: ["diagnostics"] as const,
  workspace: ["workspace"] as const,
  credentialScan: ["credential-scan"] as const,
  importedCredentials: ["imported-credentials"] as const,
};
