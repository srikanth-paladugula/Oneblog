// src/application/services/user-setting.service.ts
import { UserSettingRepository } from "../../infrastructure/repositories/user-setting.repository.js";
import { encrypt, decrypt } from "../../config/encryption.js";
import { isValidProviderModel } from "../../config/models.js";
import { SettingsService } from "./settings.service.js";
import { callLLM } from "../../infrastructure/llm/llm-client.js";
import { env } from "../../config/env.js";
import type { SetSummarizationKeyDto, SummarizationKeyResponse, SummarizationPromptResponse } from "../../domain/dtos/user-setting.dto.js";

const SUMMARIZATION_KEY = "summarizationKey";
const SUMMARIZATION_PROMPT = "summarizationPrompt";

const repo = new UserSettingRepository();
const settingsService = new SettingsService();

export class UserSettingService {
  /** Get the user's summarization key configuration (masked) */
  async getSummarizationKey(userId: string): Promise<SummarizationKeyResponse | null> {
    const setting = await repo.getByUserAndKey(userId, SUMMARIZATION_KEY);
    if (!setting) return null;

    const parsed = JSON.parse(setting.settingValue) as {
      provider: string;
      model: string;
      apiKey: string;
      endpointUrl?: string;
    };

    const decryptedKey = decrypt(parsed.apiKey);
    const masked = "****" + decryptedKey.slice(-4);

    return {
      provider: parsed.provider,
      model: parsed.model,
      maskedApiKey: masked,
      ...(parsed.endpointUrl ? { endpointUrl: parsed.endpointUrl } : {}),
    };
  }

  /** Get the raw (decrypted) summarization key — used internally for LLM calls */
  async getRawSummarizationKey(userId: string): Promise<{ provider: string; model: string; apiKey: string; endpointUrl?: string } | null> {
    const setting = await repo.getByUserAndKey(userId, SUMMARIZATION_KEY);
    if (!setting) return null;

    const parsed = JSON.parse(setting.settingValue) as {
      provider: string;
      model: string;
      apiKey: string;
      endpointUrl?: string;
    };

    return {
      provider: parsed.provider,
      model: parsed.model,
      apiKey: decrypt(parsed.apiKey),
      ...(parsed.endpointUrl ? { endpointUrl: parsed.endpointUrl } : {}),
    };
  }

  /** Set or update the summarization key */
  async setSummarizationKey(userId: string, dto: SetSummarizationKeyDto): Promise<SummarizationKeyResponse> {
    const providers = await settingsService.getModelProviders();
    if (!isValidProviderModel(providers, dto.provider, dto.model)) {
      throw new Error("Invalid provider/model combination");
    }

    const encryptedKey = encrypt(dto.apiKey);
    const value = JSON.stringify({
      provider: dto.provider,
      model: dto.model,
      apiKey: encryptedKey,
      ...(dto.endpointUrl ? { endpointUrl: dto.endpointUrl } : {}),
    });

    await repo.upsert(userId, SUMMARIZATION_KEY, value);

    const masked = "****" + dto.apiKey.slice(-4);
    return {
      provider: dto.provider,
      model: dto.model,
      maskedApiKey: masked,
      ...(dto.endpointUrl ? { endpointUrl: dto.endpointUrl } : {}),
    };
  }

  /** Test an API key by making a lightweight LLM call (no DB write) */
  async testApiKey(dto: SetSummarizationKeyDto): Promise<{ success: boolean; message: string }> {
    const providers = await settingsService.getModelProviders();
    if (!isValidProviderModel(providers, dto.provider, dto.model)) {
      return { success: false, message: "Invalid provider/model combination" };
    }

    try {
      await callLLM({
        provider: dto.provider,
        model: dto.model,
        apiKey: dto.apiKey,
        systemPrompt: "You are a helpful assistant.",
        userPrompt: "Say hello in one sentence.",
        ...(dto.endpointUrl ? { endpointUrl: dto.endpointUrl } : {}),
      });
      return { success: true, message: "API key is valid and working" };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "API key verification failed";
      return { success: false, message: msg };
    }
  }

  /** Get the user's summarization prompt, or the default from env */
  async getSummarizationPrompt(userId: string): Promise<SummarizationPromptResponse> {
    const setting = await repo.getByUserAndKey(userId, SUMMARIZATION_PROMPT);
    if (setting) {
      return { prompt: setting.settingValue, isDefault: false };
    }
    return { prompt: env.DEFAULT_SUMMARIZATION_PROMPT, isDefault: true };
  }

  /** Set or update the user's summarization prompt */
  async setSummarizationPrompt(userId: string, prompt: string): Promise<SummarizationPromptResponse> {
    await repo.upsert(userId, SUMMARIZATION_PROMPT, prompt);
    return { prompt, isDefault: false };
  }
}
