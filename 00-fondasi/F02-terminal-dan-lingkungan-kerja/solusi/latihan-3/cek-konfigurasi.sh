#!/usr/bin/env bash
# Membaca konfigurasi dari environment variable, lalu memvalidasinya.
set -euo pipefail
lingkungan="${APP_ENV:-Development}"
port="${APP_PORT:-8080}"

if ! [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] || (( port > 65535 )); then
    echo "APP_PORT tidak valid: '$port'" >&2
    exit 1
fi
echo "APP_ENV=$lingkungan APP_PORT=$port"
