#!/bin/sh
# File: kode/app/server.sh
set -eu

# Proses utama container (PID 1) harus menanggapi SIGTERM dari `docker stop`.
trap 'echo "SIGTERM diterima, server berhenti"; exit 0' TERM INT

echo "Server mendengarkan di port ${PORT}"
nc -lk -p "${PORT}" -e /app/handler.sh &
wait $!
