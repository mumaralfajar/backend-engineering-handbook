$ErrorActionPreference = 'Stop'
$modulRoot = Split-Path -Parent $PSScriptRoot
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host '=== Menguji kode Modul 13 C# ==='

$outKode = dotnet run --project (Join-Path $PSScriptRoot 'asinkron-konkurensi\AsinkronKonkurensi.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or
    $outKode -notmatch 'WhenAllStok=77 \| WhenAnyTercepat=MIRROR_UTAMA' -or
    $outKode -notmatch 'ValueTaskCache=1500000 \| CancelledCleanly=True' -or
    $outKode -notmatch 'ThreadSafety: interlocked=20 \| lock=20 \| dict=20' -or
    $outKode -notmatch 'ChannelAsyncStream=EV:MASUK,EV:TERKIRIM,EV:LUNAS') {
    Write-Error "Output kode/asinkron-konkurensi tidak sesuai:`n$outKode"
}
Write-Host 'LULUS  kode/asinkron-konkurensi'

$out1 = dotnet run (Join-Path $modulRoot 'solusi\latihan-1\WhenAllDanCancel.cs') | Out-String
if ($LASTEXITCODE -ne 0 -or $out1.Trim() -ne 'WhenAll=A+B | Cancel=True') {
    Write-Error "Latihan 1 gagal:`n$out1"
}
Write-Host 'LULUS  solusi/latihan-1 (WhenAllDanCancel.cs)'

$out2 = dotnet run --project (Join-Path $modulRoot 'solusi\latihan-2\ThreadSafetyLockInterlocked.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or $out2.Trim() -ne 'Lock=50 | Interlocked=50 | Dict=50') {
    Write-Error "Latihan 2 gagal:`n$out2"
}
Write-Host 'LULUS  solusi/latihan-2 (ThreadSafetyLockInterlocked)'

$out3 = dotnet run --project (Join-Path $modulRoot 'solusi\latihan-3\ChannelAsyncStream.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or $out3.Trim() -ne 'Stream=10-20-30') {
    Write-Error "Latihan 3 gagal:`n$out3"
}
Write-Host 'LULUS  solusi/latihan-3 (ChannelAsyncStream)'

$proj4 = Join-Path $modulRoot 'solusi\latihan-4\CekBatchGudangCli.csproj'
$out4Ok = dotnet run --project $proj4 -- 500 | Out-String
if ($LASTEXITCODE -ne 0 -or $out4Ok.Trim() -ne 'BATCH_SELESAI count=2') {
    Write-Error "Latihan 4 sukses case gagal:`n$out4Ok"
}
$null = dotnet run --project $proj4 -- 1 2>&1
if ($LASTEXITCODE -ne 2) {
    Write-Error "Latihan 4 timeout seharusnya exit code 2 (actual=$LASTEXITCODE)"
}
Write-Host 'LULUS  solusi/latihan-4 (CekBatchGudangCli)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 13 C#).'
