param([string]$Root)

$kode = Join-Path $PSScriptRoot '../../kode'
. (Join-Path $kode 'lib.ps1')
if (-not $Root) { $Root = Get-DefaultLatihanRoot }

& (Join-Path $kode 'buat-latihan.ps1') -Skenario dasar -Root $Root
$repo = Join-Path $Root 'dasar/repo'

# Urusan pertama: harga.
Invoke-Git -C $repo add menu.txt
Invoke-Git -C $repo commit -q -m 'fix(menu): perbarui harga kopi susu'

# Urusan kedua: jam buka. File .env tidak ikut karena ada di .gitignore.
Invoke-Git -C $repo add jam-buka.txt
Invoke-Git -C $repo commit -q -m 'docs: tambah jam buka'

& (Join-Path $kode 'periksa-latihan.ps1') -Latihan 1 -Root $Root
