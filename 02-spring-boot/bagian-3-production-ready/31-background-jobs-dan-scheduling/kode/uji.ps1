$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-jobs')
try {
    & .\mvnw.cmd -q test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS bank-jobs'
} finally {
    Pop-Location
}
