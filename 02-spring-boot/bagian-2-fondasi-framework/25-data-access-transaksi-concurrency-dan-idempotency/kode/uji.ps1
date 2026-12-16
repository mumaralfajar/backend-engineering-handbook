$ErrorActionPreference = 'Stop'
$proj = Join-Path $PSScriptRoot 'bank-transaksi'
Push-Location $proj
try {
    & .\mvnw.cmd -B test
    if ($LASTEXITCODE -ne 0) { throw "mvnw test gagal pada Modul 25 Spring Boot" }
    Write-Host "LULUS  Modul 25 Spring Boot (bank-transaksi)" -ForegroundColor Green
} finally {
    Pop-Location
}
