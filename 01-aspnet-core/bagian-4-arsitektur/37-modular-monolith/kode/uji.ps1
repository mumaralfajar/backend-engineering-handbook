$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test ErpModulith.slnx -c Release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS ErpModulith.slnx'
} finally {
    Pop-Location
}