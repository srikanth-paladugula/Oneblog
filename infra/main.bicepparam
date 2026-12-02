// ── Parameters file for main.bicep ────────────────────────
// Usage: az deployment group create --template-file main.bicep --parameters main.bicepparam
using 'main.bicep'

param environmentName = 'oneblog'
// Optional: set to your custom domain URL (e.g., 'https://oneblog.example.com')
param customDomainUrl = ''

// These are prompted interactively or passed via --parameters on CLI:
// param jwtSecret = ''
// param jwtRefreshSecret = ''
// param encryptionKey = ''
// param postgresAdminPassword = ''
