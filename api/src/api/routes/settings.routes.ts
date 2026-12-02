// src/api/routes/settings.routes.ts
// Fastify routes for application settings
import type { FastifyInstance } from "fastify";
import { SettingsService } from "../../application/services/settings.service.js";
import { UserSettingService } from "../../application/services/user-setting.service.js";
import { UpdateSettingsSchema } from "../../domain/dtos/settings.dto.js";
import {
  SetSummarizationKeySchema,
  TestApiKeySchema,
  SetSummarizationPromptSchema,
} from "../../domain/dtos/user-setting.dto.js";
import { SetModelProvidersSchema } from "../../domain/dtos/settings.dto.js";
import { requireAdmin } from "../middleware/auth.middleware.js";
import { formatZodError } from "../utils/format-zod-error.js";

const settingsService = new SettingsService();
const userSettingService = new UserSettingService();

export async function settingsRoutes(app: FastifyInstance) {
  // ── GET /api/settings ───────────────────────────────
  app.get("/api/settings", {
    schema: {
      tags: ["Settings"],
      summary: "Get current settings",
    },
    handler: async (_req, reply) => {
      const settings = await settingsService.get();
      return reply.send(settings);
    },
  });

  // ── PATCH /api/settings (admin only) ────────────────
  app.patch("/api/settings", {
    preHandler: [requireAdmin],
    schema: {
      tags: ["Settings"],
      summary: "Update settings (admin only)",
      body: {
        type: "object",
        properties: {
          postLimitDefault: { type: "integer" },
          scrapeIntervalMinutes: { type: "integer" },
        },
      },
    },
    handler: async (req, reply) => {
      const parsed = UpdateSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      const settings = await settingsService.update(parsed.data);
      return reply.send(settings);
    },
  });

  // ── GET /api/settings/model-providers ───────────────
  app.get("/api/settings/model-providers", {
    schema: {
      tags: ["Settings"],
      summary: "Get available LLM model providers",
    },
    handler: async (_req, reply) => {
      const providers = await settingsService.getModelProviders();
      return reply.send(providers);
    },
  });

  // ── PUT /api/settings/model-providers (admin only) ──
  app.put("/api/settings/model-providers", {
    preHandler: [requireAdmin],
    schema: {
      tags: ["Settings"],
      summary: "Replace model providers list (admin only)",
    },
    handler: async (req, reply) => {
      const parsed = SetModelProvidersSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      const result = await settingsService.setModelProviders(parsed.data.providers);
      return reply.send(result);
    },
  });

  // ── GET /api/settings/summarization ─────────────────
  app.get("/api/settings/summarization", {
    schema: {
      tags: ["Settings"],
      summary: "Get user's summarization key (masked)",
    },
    handler: async (req, reply) => {
      const result = await userSettingService.getSummarizationKey(req.user.id);
      if (!result) {
        return reply.send({ configured: false });
      }
      return reply.send({ configured: true, ...result });
    },
  });

  // ── PUT /api/settings/summarization ─────────────────
  app.put("/api/settings/summarization", {
    schema: {
      tags: ["Settings"],
      summary: "Set/update summarization API key",
    },
    handler: async (req, reply) => {
      const parsed = SetSummarizationKeySchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      const result = await userSettingService.setSummarizationKey(req.user.id, parsed.data);
      return reply.send(result);
    },
  });

  // ── POST /api/settings/summarization/test ───────────
  app.post("/api/settings/summarization/test", {
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    schema: {
      tags: ["Settings"],
      summary: "Test an API key (no DB write)",
    },
    handler: async (req, reply) => {
      const parsed = TestApiKeySchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      const result = await userSettingService.testApiKey(parsed.data);
      return reply.send(result);
    },
  });

  // ── GET /api/settings/summarization-prompt ──────────
  app.get("/api/settings/summarization-prompt", {
    schema: {
      tags: ["Settings"],
      summary: "Get user's summarization prompt (or default)",
    },
    handler: async (req, reply) => {
      const result = await userSettingService.getSummarizationPrompt(req.user.id);
      return reply.send(result);
    },
  });

  // ── PUT /api/settings/summarization-prompt ──────────
  app.put("/api/settings/summarization-prompt", {
    schema: {
      tags: ["Settings"],
      summary: "Set/update user's summarization prompt",
    },
    handler: async (req, reply) => {
      const parsed = SetSummarizationPromptSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      const result = await userSettingService.setSummarizationPrompt(req.user.id, parsed.data.prompt);
      return reply.send(result);
    },
  });
}
