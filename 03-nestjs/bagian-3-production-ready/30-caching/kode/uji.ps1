$ErrorActionPreference = 'Stop'
$appDir = Join-Path $PSScriptRoot 'antrerapi-caching'
Push-Location $appDir
try {
    pnpm install --frozen-lockfile --silent
    if ($LASTEXITCODE -ne 0) { throw "pnpm install gagal di antrerapi-caching" }
    pnpm run build
    if ($LASTEXITCODE -ne 0) { throw "pnpm build gagal di antrerapi-caching" }
    pnpm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "pnpm typecheck gagal di antrerapi-caching" }
    pnpm test
    if ($LASTEXITCODE -ne 0) { throw "vitest gagal di antrerapi-caching" }
    Write-Host "LULUS  Modul 30 NestJS (antrerapi-caching)" -ForegroundColor Green
} finally {
    Pop-Location
}
