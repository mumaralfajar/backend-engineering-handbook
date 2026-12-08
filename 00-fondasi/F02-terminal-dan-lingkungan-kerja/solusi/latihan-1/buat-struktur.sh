#!/usr/bin/env bash
# Membuat kerangka folder project fiktif "layanan-gudang".
set -euo pipefail
tujuan="${1:-${TMPDIR:-/tmp}/belajar-f02-latihan-1-bash}"
akar="$tujuan/layanan-gudang"

mkdir -p "$akar/src" "$akar/tests" "$akar/docs"
echo '# layanan-gudang' > "$akar/README.md"
echo 'APP_PORT=8080' > "$akar/.env.example"
echo '# Catatan keputusan' > "$akar/docs/keputusan.md"
