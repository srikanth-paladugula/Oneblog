// src/hooks/use-settings.ts — React Query hooks for settings
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type Settings, type ProviderInfo } from "@/lib/api";

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: api.getSettings,
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Settings>) => api.updateSettings(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings"] }),
  });
}

// ── Summarization hooks ───────────────────────────────────

export function useModelProviders() {
  return useQuery({
    queryKey: ["model-providers"],
    queryFn: api.getModelProviders,
    staleTime: 5 * 60_000, // providers don't change often
  });
}

export function useSummarizationKey() {
  return useQuery({
    queryKey: ["summarization-key"],
    queryFn: api.getSummarizationKey,
  });
}

export function useSetSummarizationKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { provider: string; model: string; apiKey: string; endpointUrl?: string }) =>
      api.setSummarizationKey(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["summarization-key"] }),
  });
}

export function useTestApiKey() {
  return useMutation({
    mutationFn: (data: { provider: string; model: string; apiKey: string; endpointUrl?: string }) =>
      api.testApiKey(data),
  });
}

export function useSummarizationPrompt() {
  return useQuery({
    queryKey: ["summarization-prompt"],
    queryFn: api.getSummarizationPrompt,
  });
}

export function useSetSummarizationPrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (prompt: string) => api.setSummarizationPrompt(prompt),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["summarization-prompt"] }),
  });
}

export function useSetModelProviders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (providers: ProviderInfo[]) => api.setModelProviders(providers),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["model-providers"] }),
  });
}
