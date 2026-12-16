$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-modulith')
try {
    & .\mvnw.cmd -q test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS bank-modulith'
} finally {
    Pop-Location
}
