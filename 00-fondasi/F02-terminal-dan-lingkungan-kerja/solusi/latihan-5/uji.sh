#!/usr/bin/env bash
set -uo pipefail
source "$(dirname "$0")/pakai-versi.sh"

akar="${TMPDIR:-/tmp}/belajar-f02-uji-5-bash"
for v in v1 v2; do
    mkdir -p "$akar/$v"
    printf '#!/usr/bin/env bash\necho %s\n' "$v" > "$akar/$v/alat"
    chmod +x "$akar/$v/alat"
done

pakai_versi "$akar" v1
pertama="$(alat)"
pakai_versi "$akar" v2
kedua="$(alat)"
entri="$(tr ':' '\n' <<< "$PATH" | grep -c "^$akar/")"
if pakai_versi "$akar" v9 2> /dev/null; then ditolak=tidak; else ditolak=ya; fi
rm -rf "$akar"

if [[ "$pertama,$kedua,$entri,$ditolak" != 'v1,v2,1,ya' ]]; then
    echo "GAGAL  $pertama,$kedua,$entri,$ditolak"
    exit 1
fi
echo 'LULUS  latihan-5'
