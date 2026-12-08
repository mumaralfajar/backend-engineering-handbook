$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')

function Assert-Contains {
    param([string]$Text, [string]$Expected, [string]$Label)
    if (-not $Text.Contains($Expected)) {
        throw "Gagal pada $Label : output tidak memuat '$Expected'. Output:`n$Text"
    }
}

Write-Host '=== Menguji kode Modul 06 C# ==='

$outKode = dotnet run --project (Join-Path $root 'kode\faktur-dan-waktu\FakturDanWaktu.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "faktur-dan-waktu gagal: $outKode" }
Assert-Contains $outKode "String refSamaSetelahConcat=False | StringBuilder='SJ-FINAL: JATI-KRS-01, JATI-MJA-02'" 'kode StringBuilder'
Assert-Contains $outKode "Format id-ID='2.450.500,00' vs Invariant='2,450,500.00'" 'kode CultureInfo'
Assert-Contains $outKode '0.1+0.2==0.3 -> double=False, decimal=True | 12.5 ToEven=12, AwayFromZero=13 | PPN=Rp 137.501' 'kode decimal rounding'
Assert-Contains $outKode 'WIB=2026-08-17 10:30 +07:00 | WITA=2026-08-17 11:30 +08:00 | WIT=2026-08-17 12:30 +09:00' 'kode TimeZoneInfo'
Assert-Contains $outKode 'telat=True (3 hari), gudangBuka=True' 'kode TimeProvider'
Assert-Contains $outKode 'Regex faktur sah -> periode=202608, urut=0042' 'kode GeneratedRegex sah'
Assert-Contains $outKode 'Regex faktur tidak valid diterima=False' 'kode GeneratedRegex invalid'
Write-Host 'LULUS  kode/faktur-dan-waktu'

$outL1 = dotnet run (Join-Path $root 'solusi\latihan-1\StringBuilderDanCulture.cs') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
Assert-Contains $outL1 'Immutability refSama=False' 'latihan-1 string immutability'
Assert-Contains $outL1 'ID=Rp 3.500.000,50 | INV=3,500,000.50' 'latihan-1 culture'
Write-Host 'LULUS  solusi/latihan-1 (StringBuilderDanCulture.cs)'

$outL2 = dotnet run --project (Join-Path $root 'solusi\latihan-2\PembulatanDecimalFaktur.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
Assert-Contains $outL2 'IEEE754=(0.1+0.2==0.3:False) | Decimal=(0.1+0.2==0.3:True)' 'latihan-2 precision'
Assert-Contains $outL2 '2.5 ToEven=2, AwayFromZero=3 | PPN=Rp 110.001' 'latihan-2 MidpointRounding'
Write-Host 'LULUS  solusi/latihan-2 (PembulatanDecimalFaktur)'

$outL3 = dotnet run --project (Join-Path $root 'solusi\latihan-3\ZonaWaktuDanTimeProvider.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
Assert-Contains $outL3 'WIB=2026-08-10 15:00 +07:00 | JamBuka=True | Telat=0 hari' 'latihan-3 sebelum telat'
Assert-Contains $outL3 'SesudahMajukan 5h -> Telat=3 hari' 'latihan-3 sesudah majukan TimeProvider'
Write-Host 'LULUS  solusi/latihan-3 (ZonaWaktuDanTimeProvider)'

$outL4 = dotnet run --project (Join-Path $root 'solusi\latihan-4\ValidasiRegexFakturCli.csproj') -- 'INV-202609-0105' 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
Assert-Contains $outL4 'SAH periode=202609 nomor=0105' 'latihan-4 CLI valid'
$null = dotnet run --project (Join-Path $root 'solusi\latihan-4\ValidasiRegexFakturCli.csproj') -- 'FAKTUR-BURUK' 2>&1
if ($LASTEXITCODE -ne 2) { throw "latihan-4 format salah harus exit 2" }
Write-Host 'LULUS  solusi/latihan-4 (ValidasiRegexFakturCli)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 06 C#).'
