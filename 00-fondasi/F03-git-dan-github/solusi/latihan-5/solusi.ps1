param([string]$Root)

$kode = Join-Path $PSScriptRoot '../../kode'
. (Join-Path $kode 'lib.ps1')
if (-not $Root) { $Root = Get-DefaultLatihanRoot }

& (Join-Path $kode 'buat-latihan.ps1') -Skenario remote -Root $Root
$andi = Join-Path $Root 'remote/andi'

# Push pertama diharapkan ditolak karena server punya commit yang belum Andi miliki.
git -C $andi push origin main
if ($LASTEXITCODE -eq 0) { throw 'Seharusnya push ditolak.' }

Invoke-Git -C $andi fetch origin
Invoke-Git -C $andi rebase origin/main
Invoke-Git -C $andi push origin main

& (Join-Path $kode 'periksa-latihan.ps1') -Latihan 5 -Root $Root
