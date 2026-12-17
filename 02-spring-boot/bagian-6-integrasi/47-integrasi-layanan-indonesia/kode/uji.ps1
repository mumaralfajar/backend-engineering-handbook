$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-indo')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-indo" }
    Write-Host "LULUS bank-indo"
} finally {
    Pop-Location
}
