#!/usr/bin/env bash
# Dua "versi" perintah bernama sapa. Yang menang adalah folder yang lebih dulu di PATH.
set -euo pipefail
akar="${TMPDIR:-/tmp}/belajar-f02-path-bash"
for versi in v1 v2; do
    mkdir -p "$akar/$versi"
    printf '#!/usr/bin/env bash\necho "halo dari %s"\n' "$versi" > "$akar/$versi/sapa"
    chmod +x "$akar/$versi/sapa"
done

path_asli="$PATH"
PATH="$akar/v1:$akar/v2:$path_asli"
sapa
PATH="$akar/v2:$akar/v1:$path_asli"
hash -r   # buang cache lokasi perintah milik bash
sapa
type -a sapa | wc -l
