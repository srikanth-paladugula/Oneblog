// src/infrastructure/repositories/user-setting.repository.ts
import { prisma } from "../../config/prisma.js";
import type { UserSetting } from "@prisma/client";

export class UserSettingRepository {
  /** Get a single setting by user + key */
  async getByUserAndKey(userId: string, settingKey: string): Promise<UserSetting | null> {
    return prisma.userSetting.findUnique({
      where: { userId_settingKey: { userId, settingKey } },
    });
  }

  /** Create or update a setting */
  async upsert(userId: string, settingKey: string, settingValue: string): Promise<UserSetting> {
    return prisma.userSetting.upsert({
      where: { userId_settingKey: { userId, settingKey } },
      create: { userId, settingKey, settingValue },
      update: { settingValue },
    });
  }

  /** Delete a setting */
  async delete(userId: string, settingKey: string): Promise<void> {
    await prisma.userSetting.deleteMany({
      where: { userId, settingKey },
    });
  }
}
