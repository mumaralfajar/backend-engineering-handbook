$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-cqrs')
try {
    & .\mvnw.cmd -q test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS bank-cqrs'
} finally {
    Pop-Location
}
