$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-cicd')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-cicd" }
    Write-Host "LULUS bank-cicd"
} finally {
    Pop-Location
}