$ErrorActionPreference = 'Stop'
$appDir = Join-Path $PSScriptRoot 'antrerapi-resilience'
Push-Location $appDir
try {
    pnpm install --frozen-lockfile --silent
    if ($LASTEXITCODE -ne 0) { throw "pnpm install gagal di antrerapi-resilience" }
    pnpm run build
    if ($LASTEXITCODE -ne 0) { throw "pnpm build gagal di antrerapi-resilience" }
    pnpm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "pnpm typecheck gagal di antrerapi-resilience" }
    pnpm test
    if ($LASTEXITCODE -ne 0) { throw "vitest gagal di antrerapi-resilience" }
    Write-Host "LULUS  Modul 33 NestJS (antrerapi-resilience)" -ForegroundColor Green
} finally {
    Pop-Location
}
