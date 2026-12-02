// src/config/models.ts — LLM model provider configuration
export interface ModelInfo {
  id: string;
  name: string;
}

export interface ProviderInfo {
  id: string;
  name: string;
  models: ModelInfo[];
  customEndpoint?: boolean;
}

/** Default providers used when seeding or if DB is empty */
export const DEFAULT_MODEL_PROVIDERS: ProviderInfo[] = [
  {
    id: "openai",
    name: "OpenAI",
    models: [
      { id: "gpt-4o", name: "GPT-4o" },
      { id: "gpt-4o-mini", name: "GPT-4o Mini" },
      { id: "gpt-4.1-nano", name: "GPT-4.1 Nano" },
    ],
  },
  {
    id: "google",
    name: "Google",
    models: [
      { id: "gemini-2.0-flash", name: "Gemini 2.0 Flash" },
      { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash" },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    models: [
      { id: "claude-sonnet-4-20250514", name: "Claude Sonnet 4" },
      { id: "claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku" },
    ],
  },
  {
    id: "groq",
    name: "Groq",
    models: [
      { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B Versatile" },
      { id: "llama-3.1-8b-instant", name: "Llama 3.1 8B Instant" },
    ],
  },
  {
    id: "azure-foundry",
    name: "Azure AI Foundry",
    models: [],
    customEndpoint: true,
  },
];

/** Validate that a provider+model combination is supported, given a provider list */
export function isValidProviderModel(providers: ProviderInfo[], providerId: string, modelId: string): boolean {
  const provider = providers.find((p) => p.id === providerId);
  if (!provider) return false;
  // Custom-endpoint providers accept any user-supplied model name
  if (provider.customEndpoint) return modelId.length > 0;
  return provider.models.some((m) => m.id === modelId);
}
