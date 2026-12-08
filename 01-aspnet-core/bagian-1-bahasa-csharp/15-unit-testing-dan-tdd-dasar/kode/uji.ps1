# Test Runner · Modul 15 · Unit testing & TDD dasar (ASP.NET Core / C#)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$gagal = 0

function Assert-Run([string]$Nama, [scriptblock]$Aksi) {
    try {
        & $Aksi
        Write-Host "LULUS  $Nama"
    }
    catch {
        Write-Host "GAGAL  $Nama : $_"
        $script:gagal++
    }
}

$sln = Join-Path $PSScriptRoot 'furnitama-testing\FurnitamaTesting.slnx'

Assert-Run 'kode/furnitama-testing (dotnet test + Coverlet >= 85%)' {
    $covDir = Join-Path $env:TEMP "cov-cs15-$(Get-Random)"
    New-Item -ItemType Directory -Path $covDir | Out-Null
    try {
        $out = dotnet test $sln --collect:"XPlat Code Coverage" --results-directory $covDir 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "dotnet test gagal: $out" }

        $xmlFile = Get-ChildItem -Path $covDir -Recurse -Filter 'coverage.cobertura.xml' | Select-Object -First 1
        if (-not $xmlFile) { throw "coverage.cobertura.xml tidak ditemukan di $covDir" }

        [xml]$covXml = Get-Content $xmlFile.FullName
        $lineRate = [double]$covXml.coverage.'line-rate'
        if ($lineRate -lt 0.85) {
            throw "Coverage garis terlalu rendah: $lineRate (minimal 0.85)"
        }
        Write-Host ("  -> Coverlet line-rate = {0:P1}" -f $lineRate)
    }
    finally {
        Remove-Item -Recurse -Force $covDir -ErrorAction SilentlyContinue
    }
}

foreach ($n in 1..3) {
    Assert-Run "solusi/latihan-$n (dotnet test)" {
        $solDir = Join-Path $root "solusi\latihan-$n"
        $out = dotnet test $solDir 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "dotnet test latihan-$n gagal: $out" }
    }
}

Assert-Run 'solusi/latihan-4 (dotnet test + Coverlet >= 85%)' {
    $sol4 = Join-Path $root 'solusi\latihan-4\Latihan4Coverage.slnx'
    $covDir = Join-Path $env:TEMP "cov-cs15-l4-$(Get-Random)"
    New-Item -ItemType Directory -Path $covDir | Out-Null
    try {
        $out = dotnet test $sol4 --collect:"XPlat Code Coverage" --results-directory $covDir 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "dotnet test latihan-4 gagal: $out" }
        $xmlFile = Get-ChildItem -Path $covDir -Recurse -Filter 'coverage.cobertura.xml' | Select-Object -First 1
        [xml]$covXml = Get-Content $xmlFile.FullName
        $lineRate = [double]$covXml.coverage.'line-rate'
        if ($lineRate -lt 0.85) { throw "Coverage latihan-4 kurang dari 85%: $lineRate" }
    }
    finally {
        Remove-Item -Recurse -Force $covDir -ErrorAction SilentlyContinue
    }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (5/5 pemeriksaan Modul 15 C#)."
