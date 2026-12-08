#!/usr/bin/env bash
# BENAR: dirname "$0" berisi folder tempat skrip ini berada.
set -euo pipefail
cat "$(dirname "$0")/app.txt"
