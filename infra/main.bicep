targetScope = 'resourceGroup'

@description('Location for the .NET API and Azure SQL Server (same region minimizes DB latency).')
param apiLocation string = 'centralindia'

@description('Location for the Next.js web app (separate region allows a second F1 Free Linux App Service Plan).')
param webLocation string = 'spaincentral'

@description('Name of the Linux Web App hosting the .NET 11 API.')
param apiAppName string = 'devmeet-egypt-api'

@description('Name of the Linux Web App hosting the Next.js 15 frontend.')
param webAppName string = 'devmeet-egypt-web'

@description('Globally unique Azure SQL logical server name.')
param sqlServerName string

@description('Azure SQL database name.')
param sqlDbName string = 'devmeetdb'

@description('Azure SQL administrator login.')
param sqlAdminLogin string = 'devmeetadmin'

@secure()
@description('Azure SQL administrator password.')
param sqlAdminPassword string

@allowed([
  'F1'
  'B1'
  'S1'
])
@description('App Service Plan SKU (F1 Free keeps monthly cost at $0).')
param appServiceSku string = 'F1'

@description('Provision Azure Key Vault + RBAC Secrets User role for the API Managed Identity.')
param enableKeyVault bool = false

@description('Provision Azure Blob Storage account + devmeet-media container + RBAC role.')
param enableBlobStorage bool = false

@description('Provision Log Analytics Workspace + Azure Application Insights.')
param enableAppInsights bool = false

@description('Public URL of the Next.js web app for CORS and payment redirects.')
param clientAppUrl string = 'https://${webAppName}.azurewebsites.net'

var suffix = uniqueString(resourceGroup().id)
var apiPlanName = '${apiAppName}-plan'
var webPlanName = '${webAppName}-plan'
var keyVaultName = take('kv-devmeet-${suffix}', 24)
var storageAccountName = take(toLower('stdevmeet${suffix}'), 24)
var logAnalyticsName = 'log-devmeet-${suffix}'
var appInsightsName = 'appi-devmeet-${suffix}'

// Built-in Azure RBAC role definition IDs
var keyVaultSecretsUserRoleId = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  '4633458b-17de-408a-b874-0445c86b69e6'
)
var storageBlobDataContributorRoleId = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  'ba92f5b4-2d11-453d-a403-e96b0029c9fe'
)

resource apiPlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: apiPlanName
  location: apiLocation
  kind: 'linux'
  sku: {
    name: appServiceSku
  }
  properties: {
    reserved: true
  }
}

resource webPlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: webPlanName
  location: webLocation
  kind: 'linux'
  sku: {
    name: appServiceSku
  }
  properties: {
    reserved: true
  }
}

resource sqlServer 'Microsoft.Sql/servers@2023-08-01-preview' = {
  name: sqlServerName
  location: apiLocation
  properties: {
    administratorLogin: sqlAdminLogin
    administratorLoginPassword: sqlAdminPassword
    version: '12.0'
    minimalTlsVersion: '1.2'
    publicNetworkAccess: 'Enabled'
  }
}

resource sqlFirewallAllowAzure 'Microsoft.Sql/servers/firewallRules@2023-08-01-preview' = {
  parent: sqlServer
  name: 'AllowAllWindowsAzureIps'
  properties: {
    startIpAddress: '0.0.0.0'
    endIpAddress: '0.0.0.0'
  }
}

resource sqlDatabase 'Microsoft.Sql/servers/databases@2023-08-01-preview' = {
  parent: sqlServer
  name: sqlDbName
  location: apiLocation
  sku: {
    name: 'GP_S_Gen5'
    tier: 'GeneralPurpose'
    family: 'Gen5'
    capacity: 2
  }
  properties: {
    collation: 'SQL_Latin1_General_CP1_CI_AS'
    maxSizeBytes: 34359738368 // 32 GB
    autoPauseDelay: 60
    minCapacity: json('0.5')
    useFreeLimit: true
    freeLimitExhaustionBehavior: 'AutoPause'
    requestedBackupStorageRedundancy: 'Local'
  }
}

resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' = if (enableKeyVault) {
  name: keyVaultName
  location: apiLocation
  properties: {
    tenantId: subscription().tenantId
    sku: {
      family: 'A'
      name: 'standard'
    }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
    publicNetworkAccess: 'Enabled'
  }
}

resource storageAccount 'Microsoft.Storage/storageAccounts@2023-05-01' = if (enableBlobStorage) {
  name: storageAccountName
  location: apiLocation
  kind: 'StorageV2'
  sku: {
    name: 'Standard_LRS'
  }
  properties: {
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: true
    supportsHttpsTrafficOnly: true
  }
}

resource blobServices 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = if (enableBlobStorage) {
  parent: storageAccount
  name: 'default'
}

resource mediaContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = if (enableBlobStorage) {
  parent: blobServices
  name: 'devmeet-media'
  properties: {
    publicAccess: 'Blob'
  }
}

resource logAnalytics 'Microsoft.OperationalInsights/workspaces@2023-09-01' = if (enableAppInsights) {
  name: logAnalyticsName
  location: apiLocation
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: 30
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = if (enableAppInsights) {
  name: appInsightsName
  location: apiLocation
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: enableAppInsights ? logAnalytics.id : null
  }
}

var baseApiAppSettings = [
  { name: 'ASPNETCORE_ENVIRONMENT', value: 'Production' }
  { name: 'ASPNETCORE_URLS', value: 'http://0.0.0.0:8080' }
  { name: 'WEBSITES_PORT', value: '8080' }
  { name: 'SCM_DO_BUILD_DURING_DEPLOYMENT', value: 'false' }
  { name: 'DatabaseProvider', value: 'SqlServer' }
  { name: 'ApplyMigrationsOnStartup', value: 'true' }
  { name: 'DisableHttpsRedirection', value: 'true' }
  { name: 'ForwardedHeaders__TrustAllProxies', value: 'true' }
  { name: 'Cors__AllowedOrigins__0', value: clientAppUrl }
  { name: 'ClientAppUrl', value: clientAppUrl }
  {
    name: 'ConnectionStrings__DefaultConnection'
    value: 'Server=tcp:${sqlServer.properties.fullyQualifiedDomainName},1433;Initial Catalog=${sqlDbName};Persist Security Info=False;User ID=${sqlAdminLogin};Password=${sqlAdminPassword};MultipleActiveResultSets=False;Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;'
  }
]

var keyVaultAppSetting = enableKeyVault
  ? [
      {
        name: 'AzureKeyVault__VaultUri'
        value: keyVault.properties.vaultUri
      }
    ]
  : []

var blobAppSetting = enableBlobStorage
  ? [
      {
        name: 'AzureBlobStorage__ServiceUri'
        value: storageAccount.properties.primaryEndpoints.blob
      }
      {
        name: 'AzureBlobStorage__ContainerName'
        value: 'devmeet-media'
      }
    ]
  : []

var appInsightsAppSetting = enableAppInsights
  ? [
      {
        name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
        value: appInsights.properties.ConnectionString
      }
    ]
  : []

resource apiApp 'Microsoft.Web/sites@2023-12-01' = {
  name: apiAppName
  location: apiLocation
  kind: 'app,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: apiPlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'DOTNETCORE|11.0'
      appCommandLine: 'dotnet /home/site/wwwroot/DevMeet.API.dll'
      alwaysOn: appServiceSku != 'F1'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      appSettings: concat(baseApiAppSettings, keyVaultAppSetting, blobAppSetting, appInsightsAppSetting)
    }
  }
}

resource webApp 'Microsoft.Web/sites@2023-12-01' = {
  name: webAppName
  location: webLocation
  kind: 'app,linux'
  properties: {
    serverFarmId: webPlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'NODE|22-lts'
      appCommandLine: 'node /home/site/wwwroot/server.js'
      alwaysOn: appServiceSku != 'F1'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      appSettings: [
        { name: 'NODE_ENV', value: 'production' }
        { name: 'PORT', value: '8080' }
        { name: 'WEBSITES_PORT', value: '8080' }
        { name: 'HOSTNAME', value: '0.0.0.0' }
        { name: 'SCM_DO_BUILD_DURING_DEPLOYMENT', value: 'false' }
        { name: 'APP_PUBLIC_URL', value: clientAppUrl }
        { name: 'NEXT_PUBLIC_API_URL', value: 'https://${apiAppName}.azurewebsites.net/api' }
        { name: 'NEXT_PUBLIC_HUB_URL', value: 'https://${apiAppName}.azurewebsites.net/comments' }
        { name: 'INTERNAL_API_URL', value: 'https://${apiAppName}.azurewebsites.net/api' }
      ]
    }
  }
}

resource apiKeyVaultSecretsUserRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (enableKeyVault) {
  scope: keyVault
  name: guid(keyVault.id, apiApp.id, keyVaultSecretsUserRoleId)
  properties: {
    roleDefinitionId: keyVaultSecretsUserRoleId
    principalId: apiApp.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

resource apiBlobContributorRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (enableBlobStorage) {
  scope: storageAccount
  name: guid(storageAccount.id, apiApp.id, storageBlobDataContributorRoleId)
  properties: {
    roleDefinitionId: storageBlobDataContributorRoleId
    principalId: apiApp.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

output apiUrl string = 'https://${apiApp.properties.defaultHostName}'
output webUrl string = 'https://${webApp.properties.defaultHostName}'
output sqlServerFqdn string = sqlServer.properties.fullyQualifiedDomainName
output keyVaultUri string = enableKeyVault ? keyVault.properties.vaultUri : ''
output blobServiceUri string = enableBlobStorage ? storageAccount.properties.primaryEndpoints.blob : ''
