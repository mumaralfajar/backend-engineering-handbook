$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')

function Assert-Contains {
    param([string]$Text, [string]$Expected, [string]$Label)
    if ($Text -notlike "*$Expected*") {
        throw "Gagal pada $Label : output tidak memuat '$Expected'. Output:`n$Text"
    }
}

Write-Host '=== Menguji kode Modul 02 C# ==='

$outMemori = dotnet run --project (Join-Path $root 'kode\konsep-memori\KonsepMemori.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "konsep-memori gagal: $outMemori" }
Assert-Contains $outMemori 'decimal 0.1 + 0.2 = 0.3 (== 0.3m? True)' 'konsep-memori decimal'
Assert-Contains $outMemori 'Value type (struct) -> rakA.Lorong=3, rakB.Lorong=9' 'konsep-memori struct'
Assert-Contains $outMemori 'Reference type (class) -> kartu1=10, kartu2=10' 'konsep-memori class'
Assert-Contains $outMemori 'checked(MaxValue + 1) melempar OverflowException' 'konsep-memori checked'
Write-Host 'LULUS  kode/konsep-memori'

# Mode argumen + mode piped stdin Console.ReadLine
$outPesananArg = dotnet run --project (Join-Path $root 'kode\kalkulator-pesanan\KalkulatorPesanan.csproj') -- "Meja Jati" 2 1000000 100000 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "kalkulator-pesanan args gagal: $outPesananArg" }
Assert-Contains $outPesananArg 'Subtotal' 'kalkulator-pesanan args'
Assert-Contains $outPesananArg '2.109.000' 'kalkulator-pesanan total'

$stdinInput = @("Kursi Teras", "4", "500000", "") -join "`n"
$outPesananStdin = $stdinInput | dotnet run --project (Join-Path $root 'kode\kalkulator-pesanan\KalkulatorPesanan.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "kalkulator-pesanan stdin gagal: $outPesananStdin" }
Assert-Contains $outPesananStdin 'Kursi Teras' 'kalkulator-pesanan stdin'
Assert-Contains $outPesananStdin '2.220.000' 'kalkulator-pesanan stdin total'

$null = dotnet run --project (Join-Path $root 'kode\kalkulator-pesanan\KalkulatorPesanan.csproj') -- "Kursi" 0 100000 2>&1
if ($LASTEXITCODE -ne 1) { throw "kalkulator-pesanan qty 0 harus exit 1, dapat $LASTEXITCODE" }
Write-Host 'LULUS  kode/kalkulator-pesanan (args, stdin ReadLine, & validasi exit 1)'

$outL1 = dotnet run (Join-Path $root 'solusi\latihan-1\KartuHarga.cs') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
Assert-Contains $outL1 '2.875.000' 'latihan-1 harga jual'
Write-Host 'LULUS  solusi/latihan-1 (KartuHarga.cs)'

$outL2 = dotnet run --project (Join-Path $root 'solusi\latihan-2\KonverterMuatan.csproj') -- jti-01 12 18.45 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
Assert-Contains $outL2 '221.40 kg' 'latihan-2 berat'
Assert-Contains $outL2 '222 kg' 'latihan-2 ceiling'
$null = dotnet run --project (Join-Path $root 'solusi\latihan-2\KonverterMuatan.csproj') -- jti-01 abc 10 2>&1
if ($LASTEXITCODE -ne 1) { throw "latihan-2 input salah harus exit 1" }
Write-Host 'LULUS  solusi/latihan-2 (KonverterMuatan)'

$outL3 = dotnet run --project (Join-Path $root 'solusi\latihan-3\DemoReferensiDanNull.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
Assert-Contains $outL3 'asli=200cm, salinan=240cm' 'latihan-3 value type'
Assert-Contains $outL3 "GudangAsal='Gudang Jepara Pusat'" 'latihan-3 null-coalescing'
Write-Host 'LULUS  solusi/latihan-3 (DemoReferensiDanNull)'

$outL4 = dotnet run --project (Join-Path $root 'solusi\latihan-4\HitungInvoiceJati.csproj') -- "CV Cendana Rekaan" "Dipan Jati" 2 4500000 true 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
Assert-Contains $outL4 '9.490.500' 'latihan-4 total'
$null = dotnet run --project (Join-Path $root 'solusi\latihan-4\HitungInvoiceJati.csproj') -- "CV Cendana Rekaan" "Dipan" 2 100000 bukanbool 2>&1
if ($LASTEXITCODE -ne 1) { throw "latihan-4 bool salah harus exit 1" }
Write-Host 'LULUS  solusi/latihan-4 (HitungInvoiceJati)'

Write-Host 'SEMUA LULUS (7/7 pemeriksaan Modul 02 C#).'
