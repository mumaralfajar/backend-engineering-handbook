$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-reactive')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-reactive" }
    Write-Host "LULUS bank-reactive"
} finally {
    Pop-Location
}
