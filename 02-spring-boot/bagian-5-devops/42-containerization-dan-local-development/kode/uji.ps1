$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-docker')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-docker" }
    Write-Host "LULUS bank-docker"
} finally {
    Pop-Location
}