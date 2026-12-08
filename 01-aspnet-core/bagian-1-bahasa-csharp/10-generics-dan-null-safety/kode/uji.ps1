$ErrorActionPreference = 'Stop'
$modulRoot = Split-Path -Parent $PSScriptRoot

Write-Host '=== Menguji kode Modul 10 C# ==='

$outKode = dotnet run --project (Join-Path $PSScriptRoot 'generik-dan-null\GenerikDanNull.csproj') | Out-String
if ($LASTEXITCODE -ne 0) { exit 1 }
if ($outKode -notmatch 'Cari SKU=Ketemu:Kursi Teras Ulin' -or
    $outKode -notmatch 'Generic Method Fallback=SKU_BELUM_TERDAFTAR' -or
    $outKode -notmatch 'Variance Out->In=KRS-01' -or
    $outKode -notmatch 'BahayaBangNull=True') {
    Write-Error "Output kode/generik-dan-null tidak sesuai:`n$outKode"
}
Write-Host 'LULUS  kode/generik-dan-null'

$out1 = dotnet run (Join-Path $modulRoot 'solusi\latihan-1\RepositoriConstraint.cs') | Out-String
if ($LASTEXITCODE -ne 0 -or $out1 -notmatch 'Ada=LMR-01:8 \| Cadangan=KOSONG') {
    Write-Error "Latihan 1 gagal:`n$out1"
}
Write-Host 'LULUS  solusi/latihan-1 (RepositoriConstraint.cs)'

$out2 = dotnet run --project (Join-Path $modulRoot 'solusi\latihan-2\VarianceDemo.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or $out2 -notmatch 'Covariant=Kursi Direktur Jati \| Contravariant=AUDIT_OK:Kursi Direktur Jati') {
    Write-Error "Latihan 2 gagal:`n$out2"
}
Write-Host 'LULUS  solusi/latihan-2 (VarianceDemo)'

$out3 = dotnet run --project (Join-Path $modulRoot 'solusi\latihan-3\NullableAndGuard.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or $out3 -notmatch 'NotNullWhen=MEJA MAKAN 6 KURSI \| HargaNullDiskon=2000000') {
    Write-Error "Latihan 3 gagal:`n$out3"
}
Write-Host 'LULUS  solusi/latihan-3 (NullableAndGuard)'

$proj4 = Join-Path $modulRoot 'solusi\latihan-4\CekKatalogNullSafeCli.csproj'
$out4Ok = dotnet run --project $proj4 -- KRS-01 10 | Out-String
if ($LASTEXITCODE -ne 0 -or $out4Ok.Trim() -ne 'HARGA_AKHIR=1350000') {
    Write-Error "Latihan 4 sukses case gagal:`n$out4Ok"
}
$null = dotnet run --project $proj4 -- TIDAK-ADA 2>&1
if ($LASTEXITCODE -ne 2) {
    Write-Error "Latihan 4 gagal case seharusnya exit code 2 (actual=$LASTEXITCODE)"
}
Write-Host 'LULUS  solusi/latihan-4 (CekKatalogNullSafeCli)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 10 C#).'
