$ErrorActionPreference = 'Stop'
$akar = Join-Path $env:TEMP 'belajar-f02-uji-4'
foreach ($v in 'a', 'b') {
    New-Item -ItemType Directory -Force -Path (Join-Path $akar $v) | Out-Null
    Set-Content -Path (Join-Path $akar "$v/contoh-f02.cmd") -Value '@echo off'
}
$pathAsli = $env:PATH
$hasil = @()
$kodeTidakAda = 0
try {
    $env:PATH = (Join-Path $akar 'b') + ';' + (Join-Path $akar 'a') + ';' + $pathAsli
    $hasil = @(& "$PSScriptRoot/cari-perintah.ps1" -Nama contoh-f02)
    & "$PSScriptRoot/cari-perintah.ps1" -Nama tidak-ada-f02
    $kodeTidakAda = $LASTEXITCODE
}
finally {
    $env:PATH = $pathAsli
    Remove-Item $akar -Recurse -Force
}
$folder = ($hasil | ForEach-Object { Split-Path (Split-Path $_) -Leaf }) -join ','
if ($folder -cne 'b,a' -or $kodeTidakAda -ne 1) {
    "GAGAL  urutan=$folder exit=$kodeTidakAda"; exit 1
}
'LULUS  latihan-4'
exit 0
