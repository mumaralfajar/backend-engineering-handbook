# Menjalankan semua contoh PowerShell dan membandingkan keluarannya.
$ErrorActionPreference = 'Stop'
$gagal = 0

function Test-Keluaran([string]$Nama, [string[]]$Aktual, [string[]]$Harapan) {
    if (($Aktual -join "`n").Replace('\', '/') -ceq ($Harapan -join "`n")) {
        "LULUS  $Nama"
    }
    else {
        "GAGAL  $Nama"
        $Aktual
        $script:gagal++
    }
}

Test-Keluaran 'navigasi' (& "$PSScriptRoot/navigasi.ps1") @(
    'docs/catatan.txt', 'src/arsip.txt', 'baris pertama', 'baris kedua')
Test-Keluaran 'analisis-akses' (& "$PSScriptRoot/analisis-akses.ps1") @(
    '2 /api/laporan', '1 /api/booking')
Test-Keluaran 'env-proses' (& "$PSScriptRoot/env-proses.ps1") @(
    'induk : Development', 'anak  : Development', 'anak  : Production', 'induk : Development')
Test-Keluaran 'urutan-path' (& "$PSScriptRoot/urutan-path.ps1") @(
    'halo dari v1', 'halo dari v2', '2')
Test-Keluaran 'baca-benar' (& "$PSScriptRoot/konfigurasi/baca-benar.ps1") @(
    'nama=layanan-booking', 'port=8080')

# baca-salah harus gagal bila dijalankan dari folder lain
Push-Location $env:TEMP
try {
    & "$PSScriptRoot/konfigurasi/baca-salah.ps1" | Out-Null
    Test-Keluaran 'baca-salah gagal dari folder lain' 'berhasil' 'error'
}
catch {
    Test-Keluaran 'baca-salah gagal dari folder lain' 'error' 'error'
}
finally {
    Pop-Location
}

if ($gagal -gt 0) { exit 1 }
