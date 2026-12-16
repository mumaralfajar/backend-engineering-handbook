$ErrorActionPreference = 'Stop'
$appDir = Join-Path $PSScriptRoot 'antrerapi-transaksi'
Push-Location $appDir
try {
    pnpm install --frozen-lockfile --silent
    if ($LASTEXITCODE -ne 0) { throw "pnpm install gagal di antrerapi-transaksi" }
    pnpm run build
    if ($LASTEXITCODE -ne 0) { throw "pnpm build gagal di antrerapi-transaksi" }
    pnpm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "pnpm typecheck gagal di antrerapi-transaksi" }
    pnpm test
    if ($LASTEXITCODE -ne 0) { throw "vitest gagal di antrerapi-transaksi" }
    Write-Host "LULUS  Modul 25 NestJS (antrerapi-transaksi)" -ForegroundColor Green
} finally {
    Pop-Location
}
