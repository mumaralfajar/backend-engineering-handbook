$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    & .\mvnw.cmd -B test
    if ($LASTEXITCODE -ne 0) { throw "mvnw test gagal pada Capstone Core Banking M1" }
    Write-Host "LULUS  Capstone Mini Core Banking M1 (core-banking)" -ForegroundColor Green
} finally {
    Pop-Location
}
