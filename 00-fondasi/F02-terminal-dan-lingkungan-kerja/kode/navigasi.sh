#!/usr/bin/env bash
# Latihan navigasi dan file. Semua perubahan terjadi di folder sementara.
set -euo pipefail
kerja="${TMPDIR:-/tmp}/belajar-f02-bash"
rm -rf "$kerja"

mkdir -p "$kerja"
cd "$kerja"
mkdir src docs
echo 'baris pertama' > docs/catatan.txt
echo 'baris kedua' >> docs/catatan.txt
cp docs/catatan.txt src/salinan.txt
mv src/salinan.txt src/arsip.txt
find . -type f | sort
cat src/arsip.txt
