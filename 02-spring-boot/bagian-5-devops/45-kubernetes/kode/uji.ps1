$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-k8s')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-k8s" }
    Write-Host "LULUS bank-k8s"
} finally {
    Pop-Location
}