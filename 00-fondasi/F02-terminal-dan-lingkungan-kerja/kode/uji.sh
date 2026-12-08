#!/usr/bin/env bash
# Menjalankan semua contoh bash dan membandingkan keluarannya.
set -uo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"
gagal=0

periksa() {
    local nama="$1" aktual="$2" harapan="$3"
    if [[ "$aktual" == "$harapan" ]]; then
        echo "LULUS  $nama"
    else
        echo "GAGAL  $nama"
        echo "$aktual"
        gagal=1
    fi
}

periksa navigasi "$(bash "$dir/navigasi.sh")" \
    $'./docs/catatan.txt\n./src/arsip.txt\nbaris pertama\nbaris kedua'
periksa analisis-akses "$(bash "$dir/analisis-akses.sh")" \
    $'2 /api/laporan\n1 /api/booking'
periksa env-proses "$(bash "$dir/env-proses.sh")" \
    $'induk : Development\nanak  : Development\nanak  : Production\ninduk : Development\nsekali: Staging\ninduk : Development'
periksa urutan-path "$(bash "$dir/urutan-path.sh")" \
    $'halo dari v1\nhalo dari v2\n2'
periksa baca-benar "$(cd /tmp && bash "$dir/konfigurasi/baca-benar.sh")" \
    $'nama=layanan-booking\nport=8080'

exit "$gagal"
