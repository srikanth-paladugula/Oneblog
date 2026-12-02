// src/domain/dtos/settings.dto.ts — Settings DTOs
import { z } from "zod";

export const UpdateSettingsSchema = z.object({
  postLimitDefault: z.coerce.number().int().positive().optional(),
  scrapeIntervalMinutes: z.coerce.number().int().positive().optional(),
});
export type UpdateSettingsDto = z.infer<typeof UpdateSettingsSchema>;

export const SettingsResponseSchema = z.object({
  postLimitDefault: z.number(),
  scrapeIntervalMinutes: z.number(),
});
export type SettingsResponseDto = z.infer<typeof SettingsResponseSchema>;

/** Schema for a single model within a provider */
const ModelInfoSchema = z.object({
  id: z.string().min(1, "Model ID is required"),
  name: z.string().min(1, "Model name is required"),
});

/** Schema for a single provider */
const ProviderInfoSchema = z.object({
  id: z.string().min(1, "Provider ID is required").regex(/^[a-z0-9-]+$/, "Provider ID must be lowercase alphanumeric with hyphens"),
  name: z.string().min(1, "Provider name is required"),
  models: z.array(ModelInfoSchema),
  customEndpoint: z.boolean().optional(),
});

/** Schema for the full model providers list (PUT body) */
export const SetModelProvidersSchema = z.object({
  providers: z.array(ProviderInfoSchema).min(1, "At least one provider is required"),
});
export type SetModelProvidersDto = z.infer<typeof SetModelProvidersSchema>;
