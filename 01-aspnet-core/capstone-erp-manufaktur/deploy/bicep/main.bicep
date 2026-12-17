param location string = resourceGroup().location

resource containerAppEnv 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'minierp-env'
  location: location
}

resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: 'minierp-kv-prod'
  location: location
  properties: {
    sku: { family: 'A', name: 'standard' }
    tenantId: subscription().tenantId
    enableRbacAuthorization: true
  }
}

resource serviceBus 'Microsoft.ServiceBus/namespaces@2022-10-01-preview' = {
  name: 'minierp-sb-prod'
  location: location
  sku: { name: 'Standard', tier: 'Standard' }
}

resource sqlServer 'Microsoft.Sql/servers@2023-08-01-preview' = {
  name: 'minierp-sql-prod'
  location: location
  properties: {
    minimalTlsVersion: '1.2'
  }
}

resource minierpApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'minierp-api'
  location: location
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    managedEnvironmentId: containerAppEnv.id
  }
}
