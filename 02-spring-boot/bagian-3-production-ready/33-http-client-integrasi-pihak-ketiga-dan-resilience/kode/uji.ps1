$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-resilience')
try {
    & .\mvnw.cmd -q test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS bank-resilience'
} finally {
    Pop-Location
}
