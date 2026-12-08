param([string]$Root)

$kode = Join-Path $PSScriptRoot '../../kode'
. (Join-Path $kode 'lib.ps1')
if (-not $Root) { $Root = Get-DefaultLatihanRoot }

& (Join-Path $kode 'buat-latihan.ps1') -Skenario konflik -Root $Root
$repo = Join-Path $Root 'konflik/repo'

Invoke-Git -C $repo switch -q feature/harga-baru

# Rebase diharapkan berhenti karena conflict.
git -C $repo rebase main
if ($LASTEXITCODE -eq 0) { throw 'Seharusnya terjadi conflict.' }

Write-TextFile -Path (Join-Path $repo 'menu.txt') -Lines @(
    'Kopi susu gula aren;20000'
    'Teh manis;8000'
    'Roti bakar;15000'
    'Pisang goreng;12000'
)
Invoke-Git -C $repo add menu.txt
Invoke-Git -C $repo rebase --continue

& (Join-Path $kode 'periksa-latihan.ps1') -Latihan 3 -Root $Root
