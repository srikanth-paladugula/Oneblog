// src/config/secrets.ts — Azure Key Vault bootstrap loader
// In production (AZURE_KEYVAULT_URL set): fetches secrets from Key Vault using Managed Identity
// In dev: skips — relies on .env file
import { DefaultAzureCredential } from "@azure/identity";
import { SecretClient } from "@azure/keyvault-secrets";

// Key Vault secret names → process.env variable names
const SECRET_MAP: Record<string, string> = {
  "jwt-secret": "JWT_SECRET",
  "jwt-refresh-secret": "JWT_REFRESH_SECRET",
  "encryption-key": "ENCRYPTION_KEY",
  "resend-api-key": "RESEND_API_KEY",
  "resend-from-email": "RESEND_FROM_EMAIL",
  "google-client-id": "GOOGLE_CLIENT_ID",
  "google-client-secret": "GOOGLE_CLIENT_SECRET",
  "microsoft-client-id": "MICROSOFT_CLIENT_ID",
  "microsoft-client-secret": "MICROSOFT_CLIENT_SECRET",
  "microsoft-tenant-id": "MICROSOFT_TENANT_ID",
};

export async function loadSecrets(): Promise<void> {
  const vaultUrl = process.env.AZURE_KEYVAULT_URL;
  if (!vaultUrl) {
    console.log("⏭️  No AZURE_KEYVAULT_URL — using .env for secrets");
    return;
  }

  console.log(`🔑  Loading secrets from Key Vault: ${vaultUrl}`);
  const credential = new DefaultAzureCredential();
  const client = new SecretClient(vaultUrl, credential);

  const results = await Promise.allSettled(
    Object.entries(SECRET_MAP).map(async ([kvName, envName]) => {
      const secret = await client.getSecret(kvName);
      if (secret.value) {
        process.env[envName] = secret.value;
      }
    })
  );

  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length > 0) {
    console.error(
      `⚠️  Failed to load ${failed.length} secret(s) from Key Vault`
    );
    for (const f of failed) {
      if (f.status === "rejected") {
        console.error(`   ${f.reason}`);
      }
    }
  }

  console.log("✅  Key Vault secrets loaded");
}
