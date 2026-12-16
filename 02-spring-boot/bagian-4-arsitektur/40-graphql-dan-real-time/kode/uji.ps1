$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-realtime')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-realtime" }
    Write-Host "LULUS bank-realtime"
} finally {
    Pop-Location
}