$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')

function Assert-Contains {
    param([string]$Text, [string]$Expected, [string]$Label)
    if (-not $Text.Contains($Expected)) {
        throw "Gagal pada $Label : output tidak memuat '$Expected'. Output:`n$Text"
    }
}

Write-Host '=== Menguji kode Modul 03 C# ==='

$outKode = dotnet run --project (Join-Path $root 'kode\alur-pesanan\AlurPesanan.csproj') -- DLR-SBY-01 Surabaya true 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "alur-pesanan gagal: $outKode" }
Assert-Contains $outKode '[SKIP] JTI-KR-02 dibatalkan (continue).' 'alur-pesanan continue'
Assert-Contains $outKode '[STOP] JTI-LM-04' 'alur-pesanan break'
Assert-Contains $outKode 'PRIORITAS_VIP_EKSPRES' 'alur-pesanan switch expression'
Assert-Contains $outKode 'Segel QC   : #01, #02, #03' 'alur-pesanan for loop'
Write-Host 'LULUS  kode/alur-pesanan'

$outL1 = dotnet run (Join-Path $root 'solusi\latihan-1\KlasifikasiStok.cs') -- 4 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
Assert-Contains $outL1 'KRITIS_SEGERA_PO' 'latihan-1 switch expression'
$null = dotnet run (Join-Path $root 'solusi\latihan-1\KlasifikasiStok.cs') -- -1 2>&1
if ($LASTEXITCODE -ne 1) { throw "latihan-1 negatif harus exit 1" }
Write-Host 'LULUS  solusi/latihan-1 (KlasifikasiStok.cs)'

$outL2 = dotnet run --project (Join-Path $root 'solusi\latihan-2\PemrosesAntreanPo.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
Assert-Contains $outL2 '[LEWATI] PO-JPR-02' 'latihan-2 continue'
Assert-Contains $outL2 '[BERHENTI] PO-JPR-04' 'latihan-2 break'
Assert-Contains $outL2 'Total PO diproses: 2' 'latihan-2 count'
Write-Host 'LULUS  solusi/latihan-2 (PemrosesAntreanPo)'

$outL3Ok = dotnet run --project (Join-Path $root 'solusi\latihan-3\RefactorGuardClause.csproj') -- AKTIF 8 7500000 true 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-3 aktif gagal: $outL3Ok" }
Assert-Contains $outL3Ok 'DISKON_15_PERSEN_TUNAI' 'latihan-3 normal path'
$outL3Tolak = dotnet run --project (Join-Path $root 'solusi\latihan-3\RefactorGuardClause.csproj') -- SUSPENDED 10 9000000 true 2>&1 | Out-String
if ($LASTEXITCODE -ne 2) { throw "latihan-3 suspended harus exit 2, dapat $LASTEXITCODE" }
Assert-Contains $outL3Tolak 'DITOLAK' 'latihan-3 guard'
Write-Host 'LULUS  solusi/latihan-3 (RefactorGuardClause)'

$outL4 = dotnet run --project (Join-Path $root 'solusi\latihan-4\SimulasiPengirimanBatch.csproj') -- JAWA 120 50 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
Assert-Contains $outL4 'Total Armada: 3' 'latihan-4 batch count'
Assert-Contains $outL4 '420.000' 'latihan-4 ongkir'
$stdinL4 = @('SUMATERA', '80', '50') -join "`n"
$outL4Stdin = $stdinL4 | dotnet run --project (Join-Path $root 'solusi\latihan-4\SimulasiPengirimanBatch.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-4 stdin gagal: $outL4Stdin" }
Assert-Contains $outL4Stdin '544.000' 'latihan-4 sumatera'
$null = dotnet run --project (Join-Path $root 'solusi\latihan-4\SimulasiPengirimanBatch.csproj') -- PAPUA 10 10 2>&1
if ($LASTEXITCODE -ne 2) { throw "latihan-4 zona asing harus exit 2" }
Write-Host 'LULUS  solusi/latihan-4 (SimulasiPengirimanBatch)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 03 C#).'
