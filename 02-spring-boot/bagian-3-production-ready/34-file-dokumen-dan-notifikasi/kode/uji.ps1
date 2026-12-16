$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-files-notif')
try {
    & .\mvnw.cmd -q test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS bank-files-notif'
} finally {
    Pop-Location
}
