$ErrorActionPreference = 'Stop'
$appDir = Join-Path $PSScriptRoot 'antrerapi-authz'
Push-Location $appDir
try {
    pnpm install --frozen-lockfile --silent
    if ($LASTEXITCODE -ne 0) { throw "pnpm install gagal di antrerapi-authz" }
    pnpm run build
    if ($LASTEXITCODE -ne 0) { throw "pnpm build gagal di antrerapi-authz" }
    pnpm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "pnpm typecheck gagal di antrerapi-authz" }
    pnpm test
    if ($LASTEXITCODE -ne 0) { throw "vitest gagal di antrerapi-authz" }
    Write-Host "LULUS  Modul 27 NestJS (antrerapi-authz)" -ForegroundColor Green
} finally {
    Pop-Location
}
