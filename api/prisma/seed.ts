// prisma/seed.ts — Seed default user and settings
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEFAULT_MODEL_PROVIDERS = JSON.stringify([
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
    id: "azure-foundry",
    name: "Azure AI Foundry",
    models: [],
    customEndpoint: true,
  },
]);

async function main() {
  // Ensure the singleton settings row exists
  const setting = await prisma.setting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      postLimitDefault: Number(process.env.POST_LIMIT_DEFAULT ?? 20),
      scrapeIntervalMinutes: Number(process.env.SCRAPE_INTERVAL_MINUTES ?? 30),
      modelProviders: DEFAULT_MODEL_PROVIDERS,
    },
  });

  // Populate model providers if the column is still empty
  if (!setting.modelProviders || setting.modelProviders === "[]") {
    await prisma.setting.update({
      where: { id: 1 },
      data: { modelProviders: DEFAULT_MODEL_PROVIDERS },
    });
  }

  console.log("✅  Seed complete");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
