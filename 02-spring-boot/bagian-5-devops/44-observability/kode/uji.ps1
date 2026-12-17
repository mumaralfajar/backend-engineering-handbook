$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-obs')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-obs" }
    Write-Host "LULUS bank-obs"
} finally {
    Pop-Location
}