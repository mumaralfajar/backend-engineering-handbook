$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')

function Assert-Contains {
    param([string]$Text, [string]$Expected, [string]$Label)
    if (-not $Text.Contains($Expected)) {
        throw "Gagal pada $Label : output tidak memuat '$Expected'. Output:`n$Text"
    }
}

Write-Host '=== Menguji kode Modul 09 C# ==='

$outKode = dotnet run --project (Join-Path $root 'kode\penanganan-error\PenangananError.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "penanganan-error gagal: $outKode" }
Assert-Contains $outKode 'StackTrace: throw; jagaFrame=True | throw ex; hilangFrame=True' 'kode stack trace'
Assert-Contains $outKode 'Tertangkap filter when: kode=STOK_HABIS, sku=JATI-KRS-01, inner=InvalidOperationException' 'kode filter when'
Assert-Contains $outKode 'IDisposable walau exception: [SMG-01] AMBIL_STOK -> DISPOSED_SYNC:SMG-01 -> CAUGHT_SYNC' 'kode IDisposable'
Assert-Contains $outKode 'IAsyncDisposable urut: ASYNC_LOG(PG-AUDIT):CEK_OPNAME -> DISPOSED_ASYNC:PG-AUDIT' 'kode IAsyncDisposable'
Assert-Contains $outKode 'Result OK=True (Rp 4.800.000) | Result Gagal=False (STOK_KURANG)' 'kode Result pattern'
Write-Host 'LULUS  kode/penanganan-error'

$outL1 = dotnet run (Join-Path $root 'solusi\latihan-1\FilterWhenDanThrow.cs') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
Assert-Contains $outL1 'FilterTransient=True | ThrowJagaAsal=True' 'latihan-1 filter + throw'
Write-Host 'LULUS  solusi/latihan-1 (FilterWhenDanThrow.cs)'

$outL2 = dotnet run --project (Join-Path $root 'solusi\latihan-2\CustomExceptionDanInner.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
Assert-Contains $outL2 'Kode=ORDER_DITOLAK | Inner=ArgumentOutOfRangeException' 'latihan-2 custom exception'
Write-Host 'LULUS  solusi/latihan-2 (CustomExceptionDanInner)'

$outL3 = dotnet run --project (Join-Path $root 'solusi\latihan-3\ResourceUsingDispose.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
Assert-Contains $outL3 'SyncDisposed=True | AsyncDisposed=True' 'latihan-3 IDisposable + IAsyncDisposable'
Write-Host 'LULUS  solusi/latihan-3 (ResourceUsingDispose)'

$outL4 = dotnet run --project (Join-Path $root 'solusi\latihan-4\ResultVsExceptionCli.csproj') -- 'JATI-KRS-01' '3' 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
Assert-Contains $outL4 'SUKSES total=2550000' 'latihan-4 CLI Result ok'
$null = dotnet run --project (Join-Path $root 'solusi\latihan-4\ResultVsExceptionCli.csproj') -- 'JATI-KRS-01' '999' 2>&1
if ($LASTEXITCODE -ne 2) { throw "latihan-4 Result gagal harus exit 2" }
Write-Host 'LULUS  solusi/latihan-4 (ResultVsExceptionCli)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 09 C#).'
