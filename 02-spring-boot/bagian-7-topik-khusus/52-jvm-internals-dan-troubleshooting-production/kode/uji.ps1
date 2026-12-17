$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-jvm')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-jvm" }
    Write-Host "LULUS bank-jvm"
} finally {
    Pop-Location
}
