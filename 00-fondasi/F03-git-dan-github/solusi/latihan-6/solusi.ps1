param([string]$Root)

$kode = Join-Path $PSScriptRoot '../../kode'
. (Join-Path $kode 'lib.ps1')
if (-not $Root) { $Root = Get-DefaultLatihanRoot }

& (Join-Path $kode 'buat-latihan.ps1') -Skenario review -Root $Root
$repo = Join-Path $Root 'review/repo'

# Perintah yang dipakai reviewer untuk membaca perubahan sebuah branch.
Invoke-Git -C $repo log --oneline main..feature/menu-baru
Invoke-Git -C $repo diff --stat main...feature/menu-baru
Invoke-Git -C $repo diff main...feature/menu-baru

exit 0
