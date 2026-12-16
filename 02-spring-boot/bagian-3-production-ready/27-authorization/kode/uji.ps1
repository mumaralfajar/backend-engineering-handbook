$ErrorActionPreference = 'Stop'
$proj = Join-Path $PSScriptRoot 'bank-authz'
Push-Location $proj
try {
    & .\mvnw.cmd -B test
    if ($LASTEXITCODE -ne 0) { throw "mvnw test gagal pada Modul 27 Spring Boot" }
    Write-Host "LULUS  Modul 27 Spring Boot (bank-authz)" -ForegroundColor Green
} finally {
    Pop-Location
}
