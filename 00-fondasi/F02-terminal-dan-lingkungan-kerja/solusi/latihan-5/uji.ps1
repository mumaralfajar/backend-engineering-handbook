$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/pakai-versi.ps1"

$akar = Join-Path $env:TEMP 'belajar-f02-uji-5'
foreach ($v in 'v1', 'v2') {
    New-Item -ItemType Directory -Force -Path (Join-Path $akar $v) | Out-Null
    Set-Content -Path (Join-Path $akar "$v/alat.cmd") -Value "@echo $v"
}
$pathAsli = $env:PATH
$hasil = @()
$entri = -1
$ditolak = $false
try {
    Use-Versi -Akar $akar -Versi v1
    $hasil += alat
    Use-Versi -Akar $akar -Versi v2
    $hasil += alat
    $entri = @($env:PATH -split ';' | Where-Object { $_.StartsWith($akar) }).Count
    try { Use-Versi -Akar $akar -Versi v9 } catch { $ditolak = $true }
}
finally {
    $env:PATH = $pathAsli
    Remove-Item $akar -Recurse -Force
}
if (($hasil -join ',') -cne 'v1,v2' -or $entri -ne 1 -or -not $ditolak) {
    "GAGAL  hasil=$($hasil -join ',') entri=$entri ditolak=$ditolak"; exit 1
}
'LULUS  latihan-5'
exit 0
