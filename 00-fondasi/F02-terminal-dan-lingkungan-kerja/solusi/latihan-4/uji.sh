#!/usr/bin/env bash
set -euo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"
akar="${TMPDIR:-/tmp}/belajar-f02-uji-4-bash"
for v in a b; do
    mkdir -p "$akar/$v"
    printf '#!/usr/bin/env bash\n' > "$akar/$v/contoh-f02"
    chmod +x "$akar/$v/contoh-f02"
done

hasil="$(PATH="$akar/b:$akar/a:$PATH" bash "$dir/cari-perintah.sh" contoh-f02)"
harapan="$akar/b/contoh-f02"$'\n'"$akar/a/contoh-f02"
[[ "$hasil" == "$harapan" ]] || { echo "GAGAL  $hasil"; exit 1; }

if bash "$dir/cari-perintah.sh" tidak-ada-f02; then
    echo 'GAGAL  perintah yang tidak ada harus exit 1'
    exit 1
fi
rm -rf "$akar"
echo 'LULUS  latihan-4'
