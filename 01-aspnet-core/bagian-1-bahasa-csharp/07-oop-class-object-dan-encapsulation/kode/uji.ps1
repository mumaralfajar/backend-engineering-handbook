$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')

function Assert-Contains {
    param([string]$Text, [string]$Expected, [string]$Label)
    if (-not $Text.Contains($Expected)) {
        throw "Gagal pada $Label : output tidak memuat '$Expected'. Output:`n$Text"
    }
}

Write-Host '=== Menguji kode Modul 07 C# ==='

$outKode = dotnet run --project (Join-Path $root 'kode\model-inventori\ModelInventori.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "model-inventori gagal: $outKode" }
Assert-Contains $outKode 'Header=PO-2026-01, Pemesan=Showroom Semarang, Catatan=Standar' 'kode object initializer'
Assert-Contains $outKode 'Class alias harga=Rp 900.000 | Tolak negatif=True' 'kode C# 14 field + class alias'
Assert-Contains $outKode 'Gudang=SMG-01 (dibuat=1): masuk=True, over=False, keluar=True, sisa=30' 'kode primary ctor + encapsulation'
Assert-Contains $outKode 'Struct asal=240000 cm3 | salin=300000 cm3' 'kode struct copy'
Assert-Contains $outKode 'Record p1==p2: True | Promo=Rp 2.200.000' 'kode record with'
Write-Host 'LULUS  kode/model-inventori'

$outL1 = dotnet run (Join-Path $root 'solusi\latihan-1\PropertyDanFieldCSharp14.cs') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
Assert-Contains $outL1 'Produk=KRS-01 | Harga=Rp 750.000 | Tolak=True' 'latihan-1 property + field'
Write-Host 'LULUS  solusi/latihan-1 (PropertyDanFieldCSharp14.cs)'

$outL2 = dotnet run --project (Join-Path $root 'solusi\latihan-2\EnkapsulasiGudangPrimaryCtor.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
Assert-Contains $outL2 'Gudang=SMG-02, Stok=35, Overditolak=True, TotalInstance=1' 'latihan-2 primary ctor'
Write-Host 'LULUS  solusi/latihan-2 (EnkapsulasiGudangPrimaryCtor)'

$outL3 = dotnet run --project (Join-Path $root 'solusi\latihan-3\StructVsClassDanRecord.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
Assert-Contains $outL3 'StructAsalBerat=10 vs Salin=25 | ClassAsal=99 | RecordSama=True' 'latihan-3 struct vs class'
Write-Host 'LULUS  solusi/latihan-3 (StructVsClassDanRecord)'

$outL4 = dotnet run --project (Join-Path $root 'solusi\latihan-4\InventoriCli.csproj') -- 'JATI-LMR-03' '12' 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
Assert-Contains $outL4 'INVENTORI_OK sku=JATI-LMR-03 stok=12' 'latihan-4 CLI valid'
$null = dotnet run --project (Join-Path $root 'solusi\latihan-4\InventoriCli.csproj') -- 'JATI-LMR-03' '-5' 2>&1
if ($LASTEXITCODE -ne 2) { throw "latihan-4 stok negatif harus exit 2" }
Write-Host 'LULUS  solusi/latihan-4 (InventoriCli)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 07 C#).'
