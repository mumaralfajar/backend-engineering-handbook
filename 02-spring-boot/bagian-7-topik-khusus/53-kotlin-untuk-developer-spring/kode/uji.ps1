$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-kotlin')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-kotlin" }
    Write-Host "LULUS bank-kotlin"
} finally {
    Pop-Location
}
