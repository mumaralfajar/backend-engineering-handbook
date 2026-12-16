$ErrorActionPreference = 'Stop'
$proj = Join-Path $PSScriptRoot 'bank-auth'
Push-Location $proj
try {
    & .\mvnw.cmd -B test
    if ($LASTEXITCODE -ne 0) { throw "mvnw test gagal pada Modul 26 Spring Boot" }
    Write-Host "LULUS  Modul 26 Spring Boot (bank-auth)" -ForegroundColor Green
} finally {
    Pop-Location
}
