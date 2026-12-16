$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test .\MiniErp.slnx -c Release
    if ($LASTEXITCODE -ne 0) { throw "dotnet test gagal pada Capstone Mini ERP M1" }
    Write-Host "LULUS  Capstone Mini ERP Manufaktur M1 (MiniErp.slnx)" -ForegroundColor Green
} finally {
    Pop-Location
}
