$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-ai')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-ai" }
    Write-Host "LULUS bank-ai"
} finally {
    Pop-Location
}
