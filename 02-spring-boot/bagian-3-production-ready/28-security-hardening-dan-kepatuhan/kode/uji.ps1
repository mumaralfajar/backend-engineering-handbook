$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-security')
try {
    & .\mvnw.cmd -q test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS bank-security'
} finally {
    Pop-Location
}
