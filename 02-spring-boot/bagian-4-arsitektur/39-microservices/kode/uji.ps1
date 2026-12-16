$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-micro')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-micro" }
    Write-Host "LULUS bank-micro"
} finally {
    Pop-Location
}