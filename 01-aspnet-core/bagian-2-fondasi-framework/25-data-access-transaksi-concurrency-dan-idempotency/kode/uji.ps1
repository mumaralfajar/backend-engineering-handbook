$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test .\ErpTransaksi.slnx -c Release
    if ($LASTEXITCODE -ne 0) { throw "dotnet test gagal pada Modul 25 ASP.NET Core" }
    Write-Host "LULUS  Modul 25 ASP.NET Core (ErpTransaksi.slnx)" -ForegroundColor Green
} finally {
    Pop-Location
}
