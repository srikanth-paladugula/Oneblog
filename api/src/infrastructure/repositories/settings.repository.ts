// src/infrastructure/repositories/settings.repository.ts
// Repository for the singleton Settings row
import { prisma } from "../../config/prisma.js";
import type { Setting } from "@prisma/client";

export class SettingsRepository {
  /** Fetch the single settings record (auto-create if missing) */
  async get(): Promise<Setting> {
    return prisma.setting.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });
  }

  /** Partial update of settings */
  async update(data: Partial<Pick<Setting, "postLimitDefault" | "scrapeIntervalMinutes" | "modelProviders">>): Promise<Setting> {
    return prisma.setting.update({
      where: { id: 1 },
      data,
    });
  }
}
