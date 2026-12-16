$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-testing')
try {
    & .\mvnw.cmd -q test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS bank-testing'
} finally {
    Pop-Location
}
