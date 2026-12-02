// src/domain/dtos/user-setting.dto.ts — Zod schemas for user settings
import { z } from "zod";

/** Set/update the summarization API key */
export const SetSummarizationKeySchema = z.object({
  provider: z.string().min(1, "Provider is required").regex(/^[a-z0-9-]+$/, "Provider ID must be lowercase alphanumeric with hyphens"),
  model: z.string().min(1, "Model is required"),
  apiKey: z.string().min(10, "API key must be at least 10 characters"),
  endpointUrl: z.string().url("Must be a valid URL").optional(),
}).refine(
  (data) => data.provider !== "azure-foundry" || (data.endpointUrl && data.endpointUrl.length > 0),
  { message: "Endpoint URL is required for Azure AI Foundry", path: ["endpointUrl"] }
);
export type SetSummarizationKeyDto = z.infer<typeof SetSummarizationKeySchema>;

/** Test an API key (same shape, no DB write) */
export const TestApiKeySchema = z.object({
  provider: z.string().min(1, "Provider is required").regex(/^[a-z0-9-]+$/, "Provider ID must be lowercase alphanumeric with hyphens"),
  model: z.string().min(1, "Model is required"),
  apiKey: z.string().min(10, "API key must be at least 10 characters"),
  endpointUrl: z.string().url("Must be a valid URL").optional(),
}).refine(
  (data) => data.provider !== "azure-foundry" || (data.endpointUrl && data.endpointUrl.length > 0),
  { message: "Endpoint URL is required for Azure AI Foundry", path: ["endpointUrl"] }
);
export type TestApiKeyDto = z.infer<typeof TestApiKeySchema>;

/** Set/update the summarization prompt */
export const SetSummarizationPromptSchema = z.object({
  prompt: z.string().min(10, "Prompt must be at least 10 characters").max(5000, "Prompt must be at most 5000 characters"),
});
export type SetSummarizationPromptDto = z.infer<typeof SetSummarizationPromptSchema>;

/** Response when reading the summarization key (API key is masked) */
export interface SummarizationKeyResponse {
  provider: string;
  model: string;
  maskedApiKey: string;
  endpointUrl?: string;
}

/** Response when reading the summarization prompt */
export interface SummarizationPromptResponse {
  prompt: string;
  isDefault: boolean;
}
