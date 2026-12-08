param([string]$Root)

$kode = Join-Path $PSScriptRoot '../../kode'
. (Join-Path $kode 'lib.ps1')
if (-not $Root) { $Root = Get-DefaultLatihanRoot }

& (Join-Path $kode 'buat-latihan.ps1') -Skenario eol -Root $Root
$repo = Join-Path $Root 'eol/repo'

Copy-Item (Join-Path $PSScriptRoot 'gitattributes.txt') (Join-Path $repo '.gitattributes')
Invoke-Git -C $repo add .gitattributes

# Normalisasi ulang file yang sudah terlanjur tersimpan dengan CRLF.
Invoke-Git -C $repo add --renormalize .
Invoke-Git -C $repo commit -q -m 'chore: seragamkan line ending ke LF'

# Working tree belum ikut berubah: hapus file lalu ambil lagi dari commit terakhir.
# Aman karena semua perubahan sudah di-commit.
Remove-Item (Join-Path $repo 'README.md'), (Join-Path $repo 'menu.txt'), (Join-Path $repo 'jalankan.sh')
Invoke-Git -C $repo restore .

& (Join-Path $kode 'periksa-latihan.ps1') -Latihan 4 -Root $Root
