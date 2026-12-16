$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    pnpm install --frozen-lockfile --silent
    if ($LASTEXITCODE -ne 0) { throw "pnpm install gagal di Capstone SaaS Booking M1" }
    pnpm run build
    if ($LASTEXITCODE -ne 0) { throw "pnpm build gagal di Capstone SaaS Booking M1" }
    pnpm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "pnpm typecheck gagal di Capstone SaaS Booking M1" }
    pnpm test
    if ($LASTEXITCODE -ne 0) { throw "vitest gagal di Capstone SaaS Booking M1" }
    Write-Host "LULUS  Capstone SaaS Booking Multi-tenant M1 (antrerapi-capstone)" -ForegroundColor Green
} finally {
    Pop-Location
}
