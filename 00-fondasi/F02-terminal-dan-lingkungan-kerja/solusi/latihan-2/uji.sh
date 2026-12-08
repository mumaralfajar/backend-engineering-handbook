#!/usr/bin/env bash
set -euo pipefail
aktual="$(bash "$(dirname "$0")/paling-lambat.sh")"
harapan=$'1900 /api/laporan\n304 /api/booking\n50 /api/pelanggan'
[[ "$aktual" == "$harapan" ]] || { echo "GAGAL  $aktual"; exit 1; }
echo 'LULUS  latihan-2'
