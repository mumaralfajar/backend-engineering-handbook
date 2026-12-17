$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-cloud')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-cloud" }
    Write-Host "LULUS bank-cloud"
} finally {
    Pop-Location
}