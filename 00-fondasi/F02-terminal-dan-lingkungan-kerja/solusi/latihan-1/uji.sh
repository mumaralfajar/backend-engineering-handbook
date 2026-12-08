#!/usr/bin/env bash
set -euo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"
tujuan="${TMPDIR:-/tmp}/belajar-f02-uji-1-bash"
rm -rf "$tujuan"

bash "$dir/buat-struktur.sh" "$tujuan"
bash "$dir/buat-struktur.sh" "$tujuan"   # dijalankan dua kali: tidak boleh error

for item in src tests docs README.md .env.example docs/keputusan.md; do
    [[ -e "$tujuan/layanan-gudang/$item" ]] || { echo "GAGAL  hilang: $item"; exit 1; }
done
grep -qx 'APP_PORT=8080' "$tujuan/layanan-gudang/.env.example" || { echo 'GAGAL  isi .env.example'; exit 1; }
rm -rf "$tujuan"
echo 'LULUS  latihan-1'
