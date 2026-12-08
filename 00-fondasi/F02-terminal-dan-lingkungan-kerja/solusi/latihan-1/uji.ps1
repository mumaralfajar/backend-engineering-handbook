$ErrorActionPreference = 'Stop'
$tujuan = Join-Path $env:TEMP 'belajar-f02-uji-1'
if (Test-Path $tujuan) { Remove-Item $tujuan -Recurse -Force }

& "$PSScriptRoot/buat-struktur.ps1" -Tujuan $tujuan
& "$PSScriptRoot/buat-struktur.ps1" -Tujuan $tujuan   # dijalankan dua kali: tidak boleh error

$akar = Join-Path $tujuan 'layanan-gudang'
$wajib = 'src', 'tests', 'docs', 'README.md', '.env.example', 'docs/keputusan.md'
$hilang = @($wajib | Where-Object { -not (Test-Path (Join-Path $akar $_)) })
$isiEnv = Get-Content (Join-Path $akar '.env.example') -ErrorAction SilentlyContinue
Remove-Item $tujuan -Recurse -Force

if ($isiEnv -cne 'APP_PORT=8080') { "GAGAL  isi .env.example: $isiEnv"; exit 1 }
if ($hilang.Count -gt 0) { "GAGAL  hilang: $($hilang -join ', ')"; exit 1 }
'LULUS  latihan-1'
