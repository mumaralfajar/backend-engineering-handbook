$ErrorActionPreference = 'Stop'
$modulRoot = Split-Path -Parent $PSScriptRoot
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host '=== Menguji kode Modul 12 C# ==='

$outKode = dotnet run --project (Join-Path $PSScriptRoot 'pola-modern\PolaModern.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or
    $outKode -notmatch 'SwitchPattern: KRS-01:Semarang \(120 unit\) => PRIORITAS_LOKAL_BESAR \| VIP => EKSPRES_LIBUR_VIP' -or
    $outKode -notmatch 'CollectionListPattern: len=4 \| rute=RENTANG:KRS-01->RAK-04' -or
    $outKode -notmatch 'CSharp14FieldNullCond: batas=250 \| catatan=SIAP_OPERASIONAL' -or
    $outKode -notmatch 'RawStringJsonLineCount=5 \| hasCabang=True') {
    Write-Error "Output kode/pola-modern tidak sesuai:`n$outKode"
}
Write-Host 'LULUS  kode/pola-modern'

$out1 = dotnet run (Join-Path $modulRoot 'solusi\latihan-1\PatternSwitchList.cs') | Out-String
if ($LASTEXITCODE -ne 0 -or $out1.Trim() -ne 'S1=RENTANG:10..80 | S2=PRIMA:99') {
    Write-Error "Latihan 1 gagal:`n$out1"
}
Write-Host 'LULUS  solusi/latihan-1 (PatternSwitchList.cs)'

$out2 = dotnet run --project (Join-Path $modulRoot 'solusi\latihan-2\CollectionRequiredRaw.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or $out2.Trim() -ne '{"kode":"BDG-01","total":4}') {
    Write-Error "Latihan 2 gagal:`n$out2"
}
Write-Host 'LULUS  solusi/latihan-2 (CollectionRequiredRaw)'

$out3 = dotnet run --project (Join-Path $modulRoot 'solusi\latihan-3\ExtensionMembersCSharp14.csproj') | Out-String
if ($LASTEXITCODE -ne 0 -or $out3.Trim() -ne 'Semarang:85/100 | Penuh=True') {
    Write-Error "Latihan 3 gagal:`n$out3"
}
Write-Host 'LULUS  solusi/latihan-3 (ExtensionMembersCSharp14)'

$proj4 = Join-Path $modulRoot 'solusi\latihan-4\KlasifikasiOrderCli.csproj'
$out4Ok = dotnet run --project $proj4 -- 120 | Out-String
if ($LASTEXITCODE -ne 0 -or $out4Ok.Trim() -ne 'KLASIFIKASI=TIER_PARTAI_BESAR') {
    Write-Error "Latihan 4 sukses case gagal:`n$out4Ok"
}
$null = dotnet run --project $proj4 -- 0 2>&1
if ($LASTEXITCODE -ne 2) {
    Write-Error "Latihan 4 gagal case seharusnya exit code 2 (actual=$LASTEXITCODE)"
}
Write-Host 'LULUS  solusi/latihan-4 (KlasifikasiOrderCli)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 12 C#).'
