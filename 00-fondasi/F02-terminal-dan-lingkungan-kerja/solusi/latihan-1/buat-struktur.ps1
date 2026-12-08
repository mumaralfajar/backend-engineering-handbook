# Membuat kerangka folder project fiktif "layanan-gudang".
param(
    [string]$Tujuan = (Join-Path $env:TEMP 'belajar-f02-latihan-1')
)
$ErrorActionPreference = 'Stop'
$akar = Join-Path $Tujuan 'layanan-gudang'

foreach ($folder in 'src', 'tests', 'docs') {
    New-Item -ItemType Directory -Force -Path (Join-Path $akar $folder) | Out-Null
}
Set-Content -Path (Join-Path $akar 'README.md') -Value '# layanan-gudang'
Set-Content -Path (Join-Path $akar '.env.example') -Value 'APP_PORT=8080'
Set-Content -Path (Join-Path $akar 'docs/keputusan.md') -Value '# Catatan keputusan'
