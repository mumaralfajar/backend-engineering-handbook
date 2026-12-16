$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-ddd')
try {
    & .\mvnw.cmd -q test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS bank-ddd'
} finally {
    Pop-Location
}
