$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-legacy')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-legacy" }
    Write-Host "LULUS bank-legacy"
} finally {
    Pop-Location
}
