$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test ErpJobs.slnx -c Release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS ErpJobs.slnx'
} finally {
    Pop-Location
}
