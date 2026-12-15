# Azure Infrastructure as Code (`infra/main.bicep`)

Defines the complete DevMeet Egypt Azure topology with zero-cost guardrails by default (`F1 Free` Linux App Services + Azure SQL Serverless Free Offer with `AutoPause`) and optional cloud-native add-ons wired via **System-Assigned Managed Identity** (`DefaultAzureCredential`):

- **API App Service (`DOTNETCORE|11.0`):** System-assigned Managed Identity, `DatabaseProvider=SqlServer`, TLS 1.2+, FTPS disabled.
- **Web App Service (`NODE|22-lts`):** Next.js 15 standalone BFF in a separate region (`spaincentral`) to stay within Azure for Students' per-region `F1` quota.
- **Azure SQL Serverless (`GP_S_Gen5`):** `useFreeLimit: true`, `freeLimitExhaustionBehavior: AutoPause`, `autoPauseDelay: 60`, `Local` backup redundancy.
- **Optional Cloud-Native Extensions (feature-flagged):**
  - `enableKeyVault=true`: Azure Key Vault (RBAC) + `Key Vault Secrets User` role assignment for `apiApp` Managed Identity (`AzureKeyVault__VaultUri`).
  - `enableBlobStorage=true`: Azure Storage Account (`devmeet-media` container) + `Storage Blob Data Contributor` role assignment (`AzureBlobStorage__ServiceUri`).
  - `enableAppInsights=true`: Log Analytics Workspace + Application Insights (`APPLICATIONINSIGHTS_CONNECTION_STRING`).

## Preview & Deploy

```bash
# Preview changes (no resources modified)
az deployment group what-if \
  -g devmeet-azure-rg \
  -f infra/main.bicep \
  -p sqlServerName=<unique-sql-server> sqlAdminPassword='<StrongPassword!>'

# Deploy free-tier baseline
az deployment group create \
  -g devmeet-azure-rg \
  -f infra/main.bicep \
  -p sqlServerName=<unique-sql-server> sqlAdminPassword='<StrongPassword!>'

# Deploy with Key Vault, Blob Storage & Application Insights enabled
az deployment group create \
  -g devmeet-azure-rg \
  -f infra/main.bicep \
  -p sqlServerName=<unique-sql-server> sqlAdminPassword='<StrongPassword!>' \
     enableKeyVault=true enableBlobStorage=true enableAppInsights=true
```
