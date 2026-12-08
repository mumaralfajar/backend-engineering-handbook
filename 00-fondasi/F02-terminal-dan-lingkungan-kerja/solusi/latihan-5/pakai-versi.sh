#!/usr/bin/env bash
# Version manager mini. Muat dengan source:  source ./pakai-versi.sh
pakai_versi() {
    local akar="$1" versi="$2" sisa='' folder
    local target="$akar/$versi"
    if [[ ! -d "$target" ]]; then
        echo "Versi tidak ditemukan: $target" >&2
        return 1
    fi
    # Buang entri versi lain dari $akar supaya PATH tidak terus memanjang
    local IFS=':'
    for folder in $PATH; do
        [[ "$folder" == "$akar/"* ]] || sisa="$sisa:$folder"
    done
    PATH="$target$sisa"
    hash -r
}
