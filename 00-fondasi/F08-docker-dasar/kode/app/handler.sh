#!/bin/sh
# File: kode/app/handler.sh
# Dijalankan sekali per koneksi: stdin berisi request, stdout menjadi response.
# Server mainan untuk belajar Docker, bukan untuk production.

read -r method path version
# Habiskan header request sampai baris kosong.
cr=$(printf '\r')
while read -r header && [ "$header" != "$cr" ]; do :; done

reply() {
    printf 'HTTP/1.1 %s\r\n' "$1"
    printf 'Content-Type: text/plain; charset=utf-8\r\n'
    printf 'Connection: close\r\n\r\n'
    printf '%s\n' "$2"
}

case "$path" in
    /)
        counter="${DATA_DIR}/kunjungan.txt"
        total=$(($(cat "$counter" 2>/dev/null || echo 0) + 1))
        echo "$total" > "$counter"
        # Tulis ke stdout proses utama (PID 1) agar muncul di `docker logs`.
        echo "${method} ${path} -> kunjungan ke-${total}" > /proc/1/fd/1
        reply "200 OK" "${SAPAAN} | kunjungan ke-${total} | host $(hostname)"
        ;;
    /health)
        reply "200 OK" "sehat"
        ;;
    *)
        reply "404 Not Found" "tidak ditemukan"
        ;;
esac
