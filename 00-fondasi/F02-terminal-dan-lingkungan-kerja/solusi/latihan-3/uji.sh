#!/usr/bin/env bash
set -uo pipefail
skrip="$(dirname "$0")/cek-konfigurasi.sh"
unset APP_ENV APP_PORT
gagal=0

# Argumen: nilai APP_PORT, exit code, keluaran yang diharapkan
periksa() {
    local nilai="$1" harapan="$2" pesan="$3" keluaran kode
    keluaran="$(APP_PORT="$nilai" bash "$skrip" 2>&1)"
    kode=$?
    if (( kode != harapan )) || [[ "$keluaran" != "$pesan" ]]; then
        echo "GAGAL  APP_PORT='$nilai' exit $kode, keluaran: $keluaran"
        gagal=1
    fi
}

periksa '' 0 'APP_ENV=Development APP_PORT=8080'
APP_ENV=Production periksa 3000 0 'APP_ENV=Production APP_PORT=3000'
periksa 1 0 'APP_ENV=Development APP_PORT=1'
periksa 65535 0 'APP_ENV=Development APP_PORT=65535'
periksa 0 1 "APP_PORT tidak valid: '0'"
periksa 65536 1 "APP_PORT tidak valid: '65536'"
periksa abc 1 "APP_PORT tidak valid: 'abc'"

(( gagal == 0 )) && echo 'LULUS  latihan-3'
exit "$gagal"
