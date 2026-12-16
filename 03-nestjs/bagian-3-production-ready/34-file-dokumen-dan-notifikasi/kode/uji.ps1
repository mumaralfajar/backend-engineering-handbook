$ErrorActionPreference = 'Stop'
$appDir = Join-Path $PSScriptRoot 'antrerapi-files-notif'
Push-Location $appDir
try {
    pnpm install --frozen-lockfile --silent
    if ($LASTEXITCODE -ne 0) { throw "pnpm install gagal di antrerapi-files-notif" }
    pnpm run build
    if ($LASTEXITCODE -ne 0) { throw "pnpm build gagal di antrerapi-files-notif" }
    pnpm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "pnpm typecheck gagal di antrerapi-files-notif" }
    pnpm test
    if ($LASTEXITCODE -ne 0) { throw "vitest gagal di antrerapi-files-notif" }
    Write-Host "LULUS  Modul 34 NestJS (antrerapi-files-notif)" -ForegroundColor Green
} finally {
    Pop-Location
}
