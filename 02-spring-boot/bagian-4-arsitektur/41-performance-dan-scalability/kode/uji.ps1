$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-perf')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-perf" }
    Write-Host "LULUS bank-perf"
} finally {
    Pop-Location
}