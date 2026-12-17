$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test ErpIndo.slnx -c Release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS ErpIndo.slnx'
} finally {
    Pop-Location
}
