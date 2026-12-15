import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type {
  ActivityQuery,
  ModelListQuery,
  Period,
  UsageQuery,
} from "@shared/types";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";

export function useBootstrap() {
  return useQuery({
    queryKey: qk.bootstrap,
    queryFn: () => api.getBootstrap(),
    staleTime: Infinity,
    retry: 1,
    refetchInterval: (query) => {
      const state = query.state.data?.connection.state;
      return state === "connected" ? false : 3_000;
    },
  });
}

export function useDashboard(period: Period) {
  return useQuery({
    queryKey: qk.dashboard(period),
    queryFn: () => api.getDashboard(period),
    placeholderData: keepPreviousData,
  });
}

export function useProviders() {
  return useQuery({
    queryKey: qk.providers,
    queryFn: () => api.listProviders(),
    placeholderData: keepPreviousData,
  });
}

export function useProvider(providerID: string | undefined, period: Period) {
  return useQuery({
    queryKey: qk.provider(providerID ?? "", period),
    queryFn: () => api.getProvider({ providerID: providerID ?? "", period }),
    enabled: Boolean(providerID),
    placeholderData: keepPreviousData,
  });
}

export function useModels(query: ModelListQuery) {
  return useQuery({
    queryKey: qk.models(query),
    queryFn: () => api.listModels(query),
    placeholderData: keepPreviousData,
  });
}

export function useModel(providerID: string | undefined, modelID: string | undefined, period: Period) {
  return useQuery({
    queryKey: qk.model(providerID ?? "", modelID ?? "", period),
    queryFn: () => api.getModel(providerID ?? "", modelID ?? "", period),
    enabled: Boolean(providerID && modelID),
    placeholderData: keepPreviousData,
  });
}

export function useQuotas() {
  return useQuery({
    queryKey: qk.quotas,
    queryFn: () => api.listQuotas(),
    placeholderData: keepPreviousData,
  });
}

export function useUsage(query: UsageQuery) {
  return useQuery({
    queryKey: qk.usage(query),
    queryFn: () => api.getUsage(query),
    placeholderData: keepPreviousData,
  });
}

export function useActivity(query: ActivityQuery) {
  return useQuery({
    queryKey: qk.activity(query),
    queryFn: () => api.listActivity(query),
    placeholderData: keepPreviousData,
  });
}

export function useAlerts() {
  return useQuery({
    queryKey: qk.alerts,
    queryFn: () => api.listAlerts(),
    placeholderData: keepPreviousData,
  });
}

export function useSettings() {
  return useQuery({
    queryKey: qk.settings,
    queryFn: () => api.getSettings(),
    staleTime: 30_000,
  });
}

export function usePluginStatus() {
  return useQuery({
    queryKey: qk.plugin,
    queryFn: () => api.getPluginStatus(),
  });
}

export function useDiagnostics(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: qk.diagnostics,
    queryFn: () => api.getDiagnostics(),
    enabled: options?.enabled ?? true,
    refetchInterval: false,
  });
}

export function useWorkspace() {
  return useQuery({
    queryKey: qk.workspace,
    queryFn: () => api.getWorkspace(),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });
}

export function useImportedCredentials() {
  return useQuery({
    queryKey: qk.importedCredentials,
    queryFn: () => api.listImportedCredentials(),
    placeholderData: keepPreviousData,
  });
}

export function useCredentialScan(enabled = false) {
  return useQuery({
    queryKey: qk.credentialScan,
    queryFn: () => api.scanCredentials(),
    enabled,
    staleTime: 10_000,
  });
}
