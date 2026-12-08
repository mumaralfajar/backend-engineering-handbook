$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')

function Assert-Contains {
    param([string]$Text, [string]$Expected, [string]$Label)
    if (-not $Text.Contains($Expected)) {
        throw "Gagal pada $Label : output tidak memuat '$Expected'. Output:`n$Text"
    }
}

Write-Host '=== Menguji kode Modul 08 C# ==='

$outKode = dotnet run --project (Join-Path $root 'kode\polimorfisme-pengiriman\PolimorfismePengiriman.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "polimorfisme-pengiriman gagal: $outKode" }
Assert-Contains $outKode 'RESI-01 (10 kg): total=Rp 170.000' 'kode base ekspedisi'
Assert-Contains $outKode 'RESI-02 (10 kg): total=Rp 270.000' 'kode sealed override kargo'
Assert-Contains $outKode "Polimorfik override=OverrideDinamis | 'new' via tipe Basis=Basis vs tipe Konkret=HiddenBaru" 'kode override vs new hiding'
Assert-Contains $outKode 'DIM interface=Armada-Jati: Rp 150.000' 'kode DIM interface'
Assert-Contains $outKode 'Komposisi biaya=Rp 150.000 | log=KIRIM:RESI-03:Armada-Jati:150000' 'kode composition'
Assert-Contains $outKode 'KodeResi HashSet unik=1 | ToString=SMG-001' 'kode Equals GetHashCode ToString'
Write-Host 'LULUS  kode/polimorfisme-pengiriman'

$outL1 = dotnet run (Join-Path $root 'solusi\latihan-1\InheritanceDanSealedOverride.cs') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
Assert-Contains $outL1 'Reguler=Rp 120.000 | Kilat=Rp 220.000' 'latihan-1 inheritance'
Write-Host 'LULUS  solusi/latihan-1 (InheritanceDanSealedOverride.cs)'

$outL2 = dotnet run --project (Join-Path $root 'solusi\latihan-2\InterfaceDanDim.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
Assert-Contains $outL2 'DIM Label=Kurir-Lokal: Rp 95.000' 'latihan-2 interface DIM'
Write-Host 'LULUS  solusi/latihan-2 (InterfaceDanDim)'

$outL3 = dotnet run --project (Join-Path $root 'solusi\latihan-3\KomposisiDanEquals.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
Assert-Contains $outL3 'TotalKomposisi=Rp 180.000 | SetUnik=1 | ToString=JKT-99' 'latihan-3 composition + equals'
Write-Host 'LULUS  solusi/latihan-3 (KomposisiDanEquals)'

$outL4 = dotnet run --project (Join-Path $root 'solusi\latihan-4\TarifKurirCli.csproj') -- 'KILAT' '5' 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
Assert-Contains $outL4 'TARIF mode=KILAT biaya=140000' 'latihan-4 CLI valid'
$null = dotnet run --project (Join-Path $root 'solusi\latihan-4\TarifKurirCli.csproj') -- 'ROKET' '5' 2>&1
if ($LASTEXITCODE -ne 2) { throw "latihan-4 mode tidak dikenal harus exit 2" }
Write-Host 'LULUS  solusi/latihan-4 (TarifKurirCli)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 08 C#).'
