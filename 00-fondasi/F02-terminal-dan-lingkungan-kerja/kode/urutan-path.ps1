# Dua "versi" perintah bernama sapa. Yang menang adalah folder yang lebih dulu di PATH.
$ErrorActionPreference = 'Stop'
$akar = Join-Path $env:TEMP 'belajar-f02-path'
foreach ($versi in 'v1', 'v2') {
    New-Item -ItemType Directory -Force -Path (Join-Path $akar $versi) | Out-Null
    Set-Content -Path (Join-Path $akar "$versi/sapa.cmd") -Value "@echo halo dari $versi"
}

$pathAsli = $env:PATH
try {
    $env:PATH = (Join-Path $akar 'v1') + ';' + (Join-Path $akar 'v2') + ';' + $pathAsli
    sapa
    $env:PATH = (Join-Path $akar 'v2') + ';' + (Join-Path $akar 'v1') + ';' + $pathAsli
    sapa
    (Get-Command sapa -All).Count
}
finally {
    $env:PATH = $pathAsli
}
