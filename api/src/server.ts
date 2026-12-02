// src/server.ts — Application entry point
import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "..", ".env") });

// ── Telemetry MUST be initialised before any other app imports ──
import "./config/telemetry.js";

import { loadSecrets } from "./config/secrets.js";
import { configureDatabaseAuth } from "./config/database.js";
import { shutdownTelemetry } from "./config/telemetry.js";
import { logger } from "./config/logger.js";

async function main() {
  // 1. Load secrets from Azure Key Vault (production) or skip (.env)
  await loadSecrets();

  // 2. Configure Entra ID token for PostgreSQL (production) or skip
  await configureDatabaseAuth();

  // 3. Now import env + app (they read process.env at import time)
  const { env } = await import("./config/env.js");
  const { buildApp } = await import("./app.js");
  const { startScheduler } = await import("./infrastructure/scheduler/index.js");

  const app = await buildApp();

  // Start the background blog-refresh scheduler
  startScheduler();

  await app.listen({ port: env.PORT, host: env.HOST });
  logger.info(`Server listening on http://${env.HOST}:${env.PORT}`);
  logger.info(`Swagger docs at http://${env.HOST}:${env.PORT}/docs`);

  // ── Graceful shutdown — flush telemetry ──
  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down…`);
    await app.close();
    await shutdownTelemetry();
    process.exit(0);
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch(async (err) => {
  logger.error("Fatal error starting server", undefined, { error: String(err) });
  await shutdownTelemetry();
  process.exit(1);
});
