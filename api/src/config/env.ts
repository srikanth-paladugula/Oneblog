// src/config/env.ts — Centralised, validated environment config
import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(3001),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string().default("postgresql://postgres:localpass@localhost:5432/oneblog"),
  POST_LIMIT_DEFAULT: z.coerce.number().int().positive().default(20),
  SCRAPE_INTERVAL_MINUTES: z.coerce.number().int().positive().default(30),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),

  // Auth
  JWT_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),

  // Email (Resend) — optional for local dev
  RESEND_API_KEY: z.string().min(1).optional(),
  RESEND_FROM_EMAIL: z
    .string()
    .refine(
      (val) => {
        const match = val.match(/^.+<(.+)>$/);
        const email = match ? match[1] : val;
        return z.string().email().safeParse(email).success;
      },
      { message: "Must be a valid email or Name <email> format" },
    )
    .default("onboarding@resend.dev"),

  // OAuth — Google (optional for local dev)
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),

  // OAuth — Microsoft Entra ID (optional for local dev)
  MICROSOFT_CLIENT_ID: z.string().min(1).optional(),
  MICROSOFT_CLIENT_SECRET: z.string().min(1).optional(),
  MICROSOFT_TENANT_ID: z.string().min(1).optional(),

  // App URL (used for OAuth redirect URIs and emails)
  APP_URL: z.string().url().default("http://localhost:5173"),

  // Azure Key Vault (production only — optional)
  AZURE_KEYVAULT_URL: z.string().url().optional(),

  // Azure Application Insights (optional — telemetry disabled if not set)
  APPLICATIONINSIGHTS_CONNECTION_STRING: z.string().optional(),

  // Azure Entra ID PostgreSQL auth (optional)
  AZURE_PG_USE_ENTRA: z.string().optional(),
  AZURE_PG_SERVER: z.string().optional(),
  AZURE_PG_DATABASE: z.string().optional(),
  AZURE_PG_USER: z.string().optional(),

  // Encryption key for sensitive user settings (generate with: openssl rand -hex 32)
  ENCRYPTION_KEY: z.string().length(64, "Must be a 64-character hex string (32 bytes)"),

  // Default summarization prompt sent to LLMs
  DEFAULT_SUMMARIZATION_PROMPT: z
    .string()
    .default(
      "Summarize the following article in 3-5 concise sentences, focusing on the key points and main takeaways."
    ),
});

/** Validated env object — fails fast on misconfiguration */
export const env = envSchema.parse(process.env);
