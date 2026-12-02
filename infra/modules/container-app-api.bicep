// API Container App — Fastify backend
param name string
param location string
param tags object = {}
param environmentId string
param identityId string
param identityClientId string
param acrLoginServer string
param imageName string = 'oneblog-api:latest'

// Environment variables
param keyVaultUri string
param pgServerFqdn string
param pgDatabaseName string
param pgUser string
param corsOrigin string
param appUrl string
param appInsightsConnectionString string = ''

resource apiApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: name
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${identityId}': {}
    }
  }
  properties: {
    managedEnvironmentId: environmentId
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: 3001
        transport: 'http'
        allowInsecure: false
      }
      registries: [
        {
          server: acrLoginServer
          identity: identityId
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'api'
          image: '${acrLoginServer}/${imageName}'
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          env: [
            { name: 'PORT', value: '3001' }
            { name: 'HOST', value: '0.0.0.0' }
            { name: 'AZURE_CLIENT_ID', value: identityClientId }
            { name: 'AZURE_KEYVAULT_URL', value: keyVaultUri }
            { name: 'AZURE_PG_USE_ENTRA', value: 'true' }
            { name: 'AZURE_PG_SERVER', value: pgServerFqdn }
            { name: 'AZURE_PG_DATABASE', value: pgDatabaseName }
            { name: 'AZURE_PG_USER', value: pgUser }
            { name: 'CORS_ORIGIN', value: corsOrigin }
            { name: 'APP_URL', value: appUrl }
            { name: 'POST_LIMIT_DEFAULT', value: '20' }
            { name: 'SCRAPE_INTERVAL_MINUTES', value: '30' }
            { name: 'NODE_ENV', value: 'production' }
            { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsightsConnectionString }
          ]
        }
      ]
      scale: {
        minReplicas: 1
        maxReplicas: 2
        rules: [
          {
            name: 'http-rule'
            http: {
              metadata: {
                concurrentRequests: '50'
              }
            }
          }
        ]
      }
    }
  }
}

output fqdn string = apiApp.properties.configuration.ingress.fqdn
output name string = apiApp.name
