#!/usr/bin/env bash
# Tiga path dengan rata-rata durasi tertinggi.
set -euo pipefail
berkas="${1:-$(dirname "$0")/../../kode/data/akses.csv}"

awk -F, 'NR > 1 { total[$3] += $5; jumlah[$3]++ }
         END    { for (p in total) printf "%.0f %s\n", total[p] / jumlah[p], p }' "$berkas" |
    sort -k1,1nr |
    head -n 3
