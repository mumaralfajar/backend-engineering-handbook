$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test ErpSecurity.slnx -c Release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS ErpSecurity.slnx'
} finally {
    Pop-Location
}
