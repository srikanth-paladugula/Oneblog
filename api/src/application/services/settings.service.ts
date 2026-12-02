// src/application/services/settings.service.ts
// Service for reading/updating application settings
import { SettingsRepository } from "../../infrastructure/repositories/settings.repository.js";
import { DEFAULT_MODEL_PROVIDERS, type ProviderInfo } from "../../config/models.js";
import type { UpdateSettingsDto } from "../../domain/dtos/settings.dto.js";

const settingsRepo = new SettingsRepository();

export class SettingsService {
  async get() {
    return settingsRepo.get();
  }

  async update(dto: UpdateSettingsDto) {
    return settingsRepo.update(dto);
  }

  /** Get model providers from DB, falling back to defaults */
  async getModelProviders(): Promise<ProviderInfo[]> {
    const settings = await settingsRepo.get();
    try {
      const parsed = JSON.parse(settings.modelProviders) as ProviderInfo[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // fall through to defaults
    }
    return DEFAULT_MODEL_PROVIDERS;
  }

  /** Replace the full model providers list (admin only) */
  async setModelProviders(providers: ProviderInfo[]): Promise<ProviderInfo[]> {
    await settingsRepo.update({ modelProviders: JSON.stringify(providers) });
    return providers;
  }
}
