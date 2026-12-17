$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-batch')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-batch" }
    Write-Host "LULUS bank-batch"
} finally {
    Pop-Location
}
