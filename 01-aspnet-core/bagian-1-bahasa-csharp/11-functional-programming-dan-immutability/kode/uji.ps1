$ErrorActionPreference = 'Stop'
$modulRoot = Split-Path -Parent $PSScriptRoot
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host '=== Menguji kode Modul 11 C# ==='

$outKode = dotnet run --project (Join-Path $PSScriptRoot 'fungsional-linq\FungsionalLinq.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or
    $outKode -notmatch 'ImmutableWith: awal=Rp 1\.200\.000 tag=2 \| baru=Rp 1\.050\.000 tag=3' -or
    $outKode -notmatch 'DelegateFuncAction: GROSIR_10=Rp 10\.800\.000 \| cocokFilter=True' -or
    $outKode -notmatch 'DeferredSebelumIterasi: hit=0' -or
    $outKode -notmatch 'DeferredSesudahToList: hit=3 \| top=KRS-BAR:Rp 1\.600\.000 \| jumlah=3 \| grup=1') {
    Write-Error "Output kode/fungsional-linq tidak sesuai:`n$outKode"
}
Write-Host 'LULUS  kode/fungsional-linq'

$out1 = dotnet run (Join-Path $modulRoot 'solusi\latihan-1\DelegateLambdaFunc.cs') | Out-String
if ($LASTEXITCODE -ne 0 -or $out1.Trim() -ne 'PpnPlusOngkir=1160000') {
    Write-Error "Latihan 1 gagal:`n$out1"
}
Write-Host 'LULUS  solusi/latihan-1 (DelegateLambdaFunc.cs)'

$out2 = dotnet run --project (Join-Path $modulRoot 'solusi\latihan-2\LinqDeferredDemo.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or $out2.Trim() -ne 'Sebelum=0 | SesudahHit=2 | Items=24,40') {
    Write-Error "Latihan 2 gagal:`n$out2"
}
Write-Host 'LULUS  solusi/latihan-2 (LinqDeferredDemo)'

$out3 = dotnet run --project (Join-Path $modulRoot 'solusi\latihan-3\RecordWithImmutability.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or $out3.Trim() -ne 'AwalCount=1:500000 | RevisiCount=2:750000') {
    Write-Error "Latihan 3 gagal:`n$out3"
}
Write-Host 'LULUS  solusi/latihan-3 (RecordWithImmutability)'

$proj4 = Join-Path $modulRoot 'solusi\latihan-4\LaporanLinqCli.csproj'
$out4Ok = dotnet run --project $proj4 -- Kursi | Out-String
if ($LASTEXITCODE -ne 0 -or $out4Ok.Trim() -ne 'LAPORAN_OK jumlah=2 total=2000000') {
    Write-Error "Latihan 4 sukses case gagal:`n$out4Ok"
}
$null = dotnet run --project $proj4 -- TidakAda 2>&1
if ($LASTEXITCODE -ne 2) {
    Write-Error "Latihan 4 gagal case seharusnya exit code 2 (actual=$LASTEXITCODE)"
}
Write-Host 'LULUS  solusi/latihan-4 (LaporanLinqCli)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 11 C#).'
