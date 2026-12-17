$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'antrerapi-multitenancy')
try {
    pnpm install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    pnpm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    pnpm run typecheck
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    pnpm test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS antrerapi-multitenancy'
} finally {
    Pop-Location
}
