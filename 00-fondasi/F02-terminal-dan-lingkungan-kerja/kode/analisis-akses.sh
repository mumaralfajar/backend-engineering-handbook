#!/usr/bin/env bash
# Menghitung request gagal (status 500 ke atas) per path.
set -euo pipefail
berkas="$(dirname "$0")/data/akses.csv"

awk -F, 'NR > 1 && $4 >= 500 { print $3 }' "$berkas" |
    sort |
    uniq -c |
    sort -k1,1nr -k2 |
    awk '{ print $1, $2 }'
