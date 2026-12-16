$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-messaging')
try {
    & .\mvnw.cmd -q test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS bank-messaging'
} finally {
    Pop-Location
}
