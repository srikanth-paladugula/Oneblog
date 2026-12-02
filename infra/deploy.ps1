<#
.SYNOPSIS
  Deploy Oneblog to Azure using Bicep + Container Apps.

.DESCRIPTION
  1. Creates a resource group
  2. Deploys infrastructure via Bicep (identity, ACR, Key Vault, PostgreSQL, Container Apps)
  3. Builds & pushes Docker images to ACR (cloud-side, no local Docker needed)
  4. Updates Container Apps with the new images
  5. Runs Prisma database migrations

.PARAMETER EnvironmentName
  Short name prefix for all Azure resources (e.g., "oneblog"). Max 12 chars, alphanumeric + hyphens.

.PARAMETER Location
  Azure region (default: eastus). Run 'az account list-locations -o table' to see options.

.PARAMETER ResourceGroup
  Resource group name (default: rg-<EnvironmentName>).

.EXAMPLE
  .\deploy.ps1 -EnvironmentName oneblog -Location eastus
#>
param(
    [Parameter(Mandatory)]
    [ValidateLength(1, 12)]
    [string]$EnvironmentName,

    [string]$Location = "eastus",

    [string]$ResourceGroup = "rg-$EnvironmentName",

    [string]$CustomDomain = "",

    [switch]$SkipInfra
)

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$repoRoot = Split-Path -Parent $scriptDir

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  Oneblog Azure Deployment" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan
Write-Host "Environment : $EnvironmentName"
Write-Host "Location    : $Location"
Write-Host "RG          : $ResourceGroup"
if ($CustomDomain) { Write-Host "Domain      : $CustomDomain" }
Write-Host "Skip Infra  : $SkipInfra"
Write-Host ""

# ── Pre-flight checks ─────────────────────────────────────
Write-Host "[1/7] Pre-flight checks..." -ForegroundColor Yellow
$null = az account show 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Error "Not logged in to Azure CLI. Run 'az login' first."
    exit 1
}

if ($SkipInfra) {
    Write-Host "  Skipping infrastructure deployment (--SkipInfra)" -ForegroundColor DarkGray
    Write-Host "[2/7] Skipping secrets (infrastructure unchanged)..." -ForegroundColor Yellow

    # Discover existing resource names from the resource group
    $acrName = (az acr list --resource-group $ResourceGroup --query "[0].name" -o tsv)
    $apiAppName = "$EnvironmentName-api"
    $uiAppName = "$EnvironmentName-ui"
    $acrLoginServer = (az acr show --name $acrName --query loginServer -o tsv)

    Write-Host "  ACR           : $acrLoginServer" -ForegroundColor DarkGray
    Write-Host "  API App       : $apiAppName" -ForegroundColor DarkGray
    Write-Host "  UI App        : $uiAppName" -ForegroundColor DarkGray
} else {

# ── Generate secrets if not provided ───────────────────────
Write-Host "[2/7] Generating secrets..." -ForegroundColor Yellow

function New-RandomSecret([int]$Length = 64) {
    $bytes = [byte[]]::new($Length / 2)
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
    return ($bytes | ForEach-Object { $_.ToString("x2") }) -join ""
}

$jwtSecret = New-RandomSecret 64
$jwtRefreshSecret = New-RandomSecret 64
$encryptionKey = New-RandomSecret 64       # 64 hex chars = 32 bytes for AES-256
$pgPassword = New-RandomSecret 32

Write-Host "  Secrets generated (stored in Key Vault, not displayed)" -ForegroundColor DarkGray

# ── Create Resource Group ──────────────────────────────────
Write-Host "[3/7] Creating resource group '$ResourceGroup'..." -ForegroundColor Yellow
az group create --name $ResourceGroup --location $Location --output none

# ── Deploy Bicep ───────────────────────────────────────────
Write-Host "[4/7] Deploying infrastructure (this takes 5-10 minutes)..." -ForegroundColor Yellow

$bicepParams = @(
    "environmentName=$EnvironmentName",
    "jwtSecret=$jwtSecret",
    "jwtRefreshSecret=$jwtRefreshSecret",
    "encryptionKey=$encryptionKey",
    "postgresAdminPassword=$pgPassword"
)
if ($CustomDomain) {
    $bicepParams += "customDomainUrl=$CustomDomain"
}

$deployment = az deployment group create `
    --resource-group $ResourceGroup `
    --template-file "$scriptDir\main.bicep" `
    --parameters @bicepParams `
    --output json | ConvertFrom-Json

if ($LASTEXITCODE -ne 0) {
    Write-Error "Bicep deployment failed. Check the Azure Portal for details."
    exit 1
}

# Extract outputs
$acrName = $deployment.properties.outputs.acrName.value
$acrLoginServer = $deployment.properties.outputs.acrLoginServer.value
$apiAppName = $deployment.properties.outputs.apiAppName.value
$uiAppName = $deployment.properties.outputs.uiAppName.value
$apiAppFqdn = $deployment.properties.outputs.apiAppFqdn.value
$uiAppFqdn = $deployment.properties.outputs.uiAppFqdn.value
$keyVaultName = $deployment.properties.outputs.keyVaultName.value

Write-Host "  ACR           : $acrLoginServer" -ForegroundColor DarkGray
Write-Host "  API App       : $apiAppName" -ForegroundColor DarkGray
Write-Host "  UI App        : $uiAppName" -ForegroundColor DarkGray

} # end of if/else SkipInfra

# ── Build & Push Docker images ─────────────────────────────
Write-Host "[5/7] Building & pushing Docker images (cloud build, no local Docker needed)..." -ForegroundColor Yellow

Write-Host "  Building API image..." -ForegroundColor DarkGray
az acr build `
    --registry $acrName `
    --image "oneblog-api:latest" `
    --file "$repoRoot\api\Dockerfile" `
    "$repoRoot\api" `
    --no-logs 2>&1

Write-Host "  Building UI image..." -ForegroundColor DarkGray
az acr build `
    --registry $acrName `
    --image "oneblog-ui:latest" `
    --file "$repoRoot\ui\Dockerfile" `
    "$repoRoot\ui" `
    --no-logs 2>&1

# ── Update Container Apps with new images ──────────────────
Write-Host "[6/7] Updating Container Apps with new images..." -ForegroundColor Yellow

if ($SkipInfra -and $CustomDomain) {
    Write-Host "  Updating API env vars for custom domain: $CustomDomain" -ForegroundColor DarkGray
    az containerapp update `
        --name $apiAppName `
        --resource-group $ResourceGroup `
        --image "$acrLoginServer/oneblog-api:latest" `
        --set-env-vars "CORS_ORIGIN=$CustomDomain" "APP_URL=$CustomDomain" `
        --output none
} else {
    az containerapp update `
        --name $apiAppName `
        --resource-group $ResourceGroup `
        --image "$acrLoginServer/oneblog-api:latest" `
        --output none
}

az containerapp update `
    --name $uiAppName `
    --resource-group $ResourceGroup `
    --image "$acrLoginServer/oneblog-ui:latest" `
    --output none

# ── Run database migrations ────────────────────────────────
Write-Host "[7/7] Running Prisma database migrations..." -ForegroundColor Yellow
Write-Host "  Waiting for API container to start..." -ForegroundColor DarkGray

# Give the container a moment to start up
$maxRetries = 12
$retryCount = 0
do {
    $retryCount++
    $replicas = az containerapp replica list `
        --name $apiAppName `
        --resource-group $ResourceGroup `
        --output json 2>$null | ConvertFrom-Json
    if ($replicas -and $replicas.Count -gt 0) { break }
    if ($retryCount -ge $maxRetries) {
        Write-Warning "  API container not running after ${maxRetries} attempts. You may need to run migrations manually."
        Write-Warning "  Run: az containerapp exec --name $apiAppName --resource-group $ResourceGroup --command 'npx prisma migrate deploy'"
        break
    }
    Write-Host "  Waiting for replica... (attempt $retryCount/$maxRetries)" -ForegroundColor DarkGray
    Start-Sleep -Seconds 10
} while ($true)

if ($replicas -and $replicas.Count -gt 0) {
    az containerapp exec `
        --name $apiAppName `
        --resource-group $ResourceGroup `
        --command "npx prisma migrate deploy" `
        --output none
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  Migrations applied successfully" -ForegroundColor DarkGray
    } else {
        Write-Warning "  Migration command returned non-zero exit code. Check logs in Azure Portal."
    }
}

# ── Done ───────────────────────────────────────────────────
Write-Host "`n========================================" -ForegroundColor Green
Write-Host "  Deployment Complete!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Green
Write-Host "UI  : https://$uiAppFqdn" -ForegroundColor Cyan
Write-Host "API : https://$apiAppFqdn" -ForegroundColor Cyan
Write-Host "Docs: https://$apiAppFqdn/docs" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "  1. Visit the UI URL and sign up for an account"
Write-Host "  2. Add your first blog feed"
Write-Host "  3. (Optional) Add OAuth secrets to Key Vault for Google/Microsoft login:"
Write-Host "     az keyvault secret set --vault-name $keyVaultName --name google-client-id --value <YOUR_VALUE>"
Write-Host "     az keyvault secret set --vault-name $keyVaultName --name google-client-secret --value <YOUR_VALUE>"
Write-Host ""
