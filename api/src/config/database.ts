// src/config/database.ts — Entra ID token-based PostgreSQL authentication
// In production (AZURE_PG_USE_ENTRA=true): uses Managed Identity token as PG password
// In dev: either Azure CLI credentials (Option A) or plain DATABASE_URL from .env (Option B)
import { DefaultAzureCredential } from "@azure/identity";

const PG_TOKEN_SCOPE = "https://ossrdbms-aad.database.windows.net/.default";
const TOKEN_REFRESH_INTERVAL_MS = 45 * 60 * 1000; // 45 minutes

let refreshTimer: ReturnType<typeof setInterval> | null = null;

export async function configureDatabaseAuth(): Promise<void> {
  const useEntra = process.env.AZURE_PG_USE_ENTRA === "true";
  if (!useEntra) {
    console.log("⏭️  AZURE_PG_USE_ENTRA not set — using DATABASE_URL from env");
    return;
  }

  const server = process.env.AZURE_PG_SERVER;
  const database = process.env.AZURE_PG_DATABASE;
  const user = process.env.AZURE_PG_USER;

  if (!server || !database || !user) {
    throw new Error(
      "AZURE_PG_USE_ENTRA=true requires AZURE_PG_SERVER, AZURE_PG_DATABASE, and AZURE_PG_USER"
    );
  }

  await refreshDatabaseToken(server, database, user);

  // Schedule periodic token refresh
  refreshTimer = setInterval(async () => {
    try {
      await refreshDatabaseToken(server, database, user);
      console.log("🔄  Database token refreshed");
    } catch (err) {
      console.error("Failed to refresh database token:", err);
    }
  }, TOKEN_REFRESH_INTERVAL_MS);
}

async function refreshDatabaseToken(
  server: string,
  database: string,
  user: string
): Promise<void> {
  console.log("🔑  Fetching Entra ID token for PostgreSQL...");
  const credential = new DefaultAzureCredential();
  const tokenResponse = await credential.getToken(PG_TOKEN_SCOPE);

  const password = encodeURIComponent(tokenResponse.token);
  const encodedUser = encodeURIComponent(user);

  process.env.DATABASE_URL =
    `postgresql://${encodedUser}:${password}@${server}:5432/${database}?sslmode=require`;

  console.log("✅  DATABASE_URL configured with Entra ID token");
}


