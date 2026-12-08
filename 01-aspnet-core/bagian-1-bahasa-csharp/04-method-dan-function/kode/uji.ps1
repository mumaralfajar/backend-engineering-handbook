$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')

function Assert-Contains {
    param([string]$Text, [string]$Expected, [string]$Label)
    if (-not $Text.Contains($Expected)) {
        throw "Gagal pada $Label : output tidak memuat '$Expected'. Output:`n$Text"
    }
}

Write-Host '=== Menguji kode Modul 04 C# ==='

$outKode = dotnet run --project (Join-Path $root 'kode\layanan-hitung\LayananHitung.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "layanan-hitung gagal: $outKode" }
Assert-Contains $outKode '72.000 cm3' 'kode in struct'
Assert-Contains $outKode '4.995.000' 'kode tuple'
Assert-Contains $outKode '245.000' 'kode params ReadOnlySpan'
Assert-Contains $outKode 'stokJepara=7, sisa=7' 'kode ref/out'
Assert-Contains $outKode '1.870.000' 'kode rekursi BOM'
Write-Host 'LULUS  kode/layanan-hitung'

$outL1 = dotnet run (Join-Path $root 'solusi\latihan-1\HitungOngkirMethod.cs') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
Assert-Contains $outL1 '240.000' 'latihan-1 named + default'
Assert-Contains $outL1 '300.000' 'latihan-1 params Span'
Write-Host 'LULUS  solusi/latihan-1 (HitungOngkirMethod.cs)'

$outL2 = dotnet run --project (Join-Path $root 'solusi\latihan-2\DemoRefOutIn.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
Assert-Contains $outL2 'Stok (ref)=14' 'latihan-2 ref'
Assert-Contains $outL2 '600.000' 'latihan-2 out'
$null = dotnet run --project (Join-Path $root 'solusi\latihan-2\DemoRefOutIn.csproj') -- 75 2>&1
if ($LASTEXITCODE -ne 1) { throw "latihan-2 persen 75 harus exit 1" }
Write-Host 'LULUS  solusi/latihan-2 (DemoRefOutIn)'

$outL3 = dotnet run --project (Join-Path $root 'solusi\latihan-3\OverloadDanLocalFunc.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
Assert-Contains $outL3 '1.750.000' 'latihan-3 nominal'
Assert-Contains $outL3 '1.650.000' 'latihan-3 persen'
Write-Host 'LULUS  solusi/latihan-3 (OverloadDanLocalFunc)'

$outL4 = dotnet run --project (Join-Path $root 'solusi\latihan-4\KalkulatorBomRekursif.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
Assert-Contains $outL4 '15 node komponen' 'latihan-4 jumlah node'
Assert-Contains $outL4 '2.960.000' 'latihan-4 biaya BOM'
$null = dotnet run --project (Join-Path $root 'solusi\latihan-4\KalkulatorBomRekursif.csproj') -- 1 2>&1
if ($LASTEXITCODE -ne 2) { throw "latihan-4 melebihi maxDepth harus exit 2" }
Write-Host 'LULUS  solusi/latihan-4 (KalkulatorBomRekursif)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 04 C#).'
