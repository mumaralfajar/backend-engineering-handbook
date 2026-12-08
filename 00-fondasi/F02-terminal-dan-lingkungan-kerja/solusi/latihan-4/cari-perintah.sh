#!/usr/bin/env bash
# Menampilkan semua file di PATH yang cocok dengan sebuah nama perintah, sesuai urutan pencarian.
set -euo pipefail
nama="${1:?pakai: cari-perintah.sh <nama>}"
ketemu=0

IFS=':' read -r -a folder_path <<< "$PATH"
for folder in "${folder_path[@]}"; do
    calon="$folder/$nama"
    if [[ -f "$calon" && -x "$calon" ]]; then
        echo "$calon"
        ketemu=1
    fi
done
(( ketemu == 1 ))
