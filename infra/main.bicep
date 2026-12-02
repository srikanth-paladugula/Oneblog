// ── Main Bicep Orchestrator ────────────────────────────────
// Deploys: Identity → ACR → Key Vault → PostgreSQL → Container Apps Env → API → UI
targetScope = 'resourceGroup'

@description('Azure region for all resources')
param location string = resourceGroup().location

@description('Environment name used as prefix for resource names')
@minLength(1)
@maxLength(12)
param environmentName string

@description('JWT signing secret (min 32 characters)')
@secure()
@minLength(32)
param jwtSecret string

@description('JWT refresh token signing secret (min 32 characters)')
@secure()
@minLength(32)
param jwtRefreshSecret string

@description('AES-256 encryption key (64-char hex string)')
@secure()
@minLength(64)
@maxLength(64)
param encryptionKey string

@description('PostgreSQL administrator password')
@secure()
@minLength(8)
param postgresAdminPassword string

@description('Custom domain URL for the UI (e.g., https://oneblog.example.com). If empty, uses default Container Apps domain.')
param customDomainUrl string = ''

var prefix = environmentName
var tags = {
  environment: environmentName
  project: 'oneblog'
}

// ── 1. User-Assigned Managed Identity ─────────────────────
module identity 'modules/identity.bicep' = {
  name: 'identity'
  params: {
    name: '${prefix}-identity'
    location: location
    tags: tags
  }
}

// ── 2. Azure Container Registry ───────────────────────────
module acr 'modules/acr.bicep' = {
  name: 'acr'
  params: {
    name: replace('${prefix}acr', '-', '') // ACR names must be alphanumeric
    location: location
    tags: tags
    identityPrincipalId: identity.outputs.principalId
  }
}

// ── 3. Azure Key Vault ────────────────────────────────────
module keyVault 'modules/keyvault.bicep' = {
  name: 'keyvault'
  params: {
    name: '${prefix}-kv'
    location: location
    tags: tags
    identityPrincipalId: identity.outputs.principalId
    jwtSecret: jwtSecret
    jwtRefreshSecret: jwtRefreshSecret
    encryptionKey: encryptionKey
  }
}

// ── 4. PostgreSQL Flexible Server ─────────────────────────
module postgres 'modules/postgres.bicep' = {
  name: 'postgres'
  params: {
    name: '${prefix}-pg'
    location: location
    tags: tags
    identityName: identity.outputs.name
    identityPrincipalId: identity.outputs.principalId
    administratorLoginPassword: postgresAdminPassword
  }
}

// ── 5. Container Apps Environment ─────────────────────────
module containerAppsEnv 'modules/container-apps-env.bicep' = {
  name: 'container-apps-env'
  params: {
    name: '${prefix}-cae'
    location: location
    tags: tags
  }
}

// ── 5b. Application Insights ──────────────────────────────
module appInsights 'modules/appinsights.bicep' = {
  name: 'appinsights'
  params: {
    name: '${prefix}-ai'
    location: location
    tags: tags
    logAnalyticsWorkspaceId: containerAppsEnv.outputs.logAnalyticsWorkspaceId
  }
}

// ── 6. API Container App ──────────────────────────────────
module apiApp 'modules/container-app-api.bicep' = {
  name: 'container-app-api'
  params: {
    name: '${prefix}-api'
    location: location
    tags: tags
    environmentId: containerAppsEnv.outputs.id
    identityId: identity.outputs.id
    identityClientId: identity.outputs.clientId
    acrLoginServer: acr.outputs.loginServer
    keyVaultUri: keyVault.outputs.vaultUri
    pgServerFqdn: postgres.outputs.serverFqdn
    pgDatabaseName: postgres.outputs.databaseName
    pgUser: identity.outputs.name
    corsOrigin: !empty(customDomainUrl) ? customDomainUrl : 'https://${prefix}-ui.${containerAppsEnv.outputs.defaultDomain}'
    appUrl: !empty(customDomainUrl) ? customDomainUrl : 'https://${prefix}-ui.${containerAppsEnv.outputs.defaultDomain}'
    appInsightsConnectionString: appInsights.outputs.connectionString
  }
}

// ── 7. UI Container App ──────────────────────────────────
module uiApp 'modules/container-app-ui.bicep' = {
  name: 'container-app-ui'
  params: {
    name: '${prefix}-ui'
    location: location
    tags: tags
    environmentId: containerAppsEnv.outputs.id
    identityId: identity.outputs.id
    acrLoginServer: acr.outputs.loginServer
    apiInternalUrl: 'http://${apiApp.outputs.name}'
  }
}

// ── Outputs ───────────────────────────────────────────────
output acrLoginServer string = acr.outputs.loginServer
output acrName string = acr.outputs.name
output apiAppFqdn string = apiApp.outputs.fqdn
output apiAppName string = apiApp.outputs.name
output uiAppFqdn string = uiApp.outputs.fqdn
output uiAppName string = uiApp.outputs.name
output keyVaultName string = keyVault.outputs.name
output postgresServerName string = postgres.outputs.serverName
output identityName string = identity.outputs.name
output identityClientId string = identity.outputs.clientId
output appInsightsName string = appInsights.outputs.name
