# Test Runner · Modul 17 · Mengenal Framework & Anatomi Project (ASP.NET Core 10)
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

Write-Host "=== Menguji kode Modul 17 ASP.NET Core 10 ==="

Assert-Run 'kode/AnatomiErp.slnx (dotnet test)' {
    $slnx = Join-Path $PSScriptRoot 'AnatomiErp.slnx'
    $out = dotnet test $slnx -c Release --nologo 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw $out }
    Get-ChildItem -Path $PSScriptRoot -Directory -Recurse | Where-Object { $_.Name -in @('bin', 'obj') } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
}

foreach ($n in 1..4) {
    Assert-Run "solusi/latihan-$n (dotnet test)" {
        $solDir = Join-Path $root "solusi\latihan-$n"
        $testCsproj = Join-Path $solDir "Latihan$n.Tests\Latihan$n.Tests.csproj"
        $out = dotnet test $testCsproj -c Release --nologo 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw $out }
        Get-ChildItem -Path $solDir -Directory -Recurse | Where-Object { $_.Name -in @('bin', 'obj') } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (5/5 pemeriksaan Modul 17 ASP.NET Core)."
