#!/usr/bin/env bash
# Environment variable diwariskan dari proses induk ke proses anak, tidak sebaliknya.
set -euo pipefail
export APP_ENV='Development'
echo "induk : $APP_ENV"
bash -c 'echo "anak  : $APP_ENV"; APP_ENV=Production; echo "anak  : $APP_ENV"'
echo "induk : $APP_ENV"

# Variabel hanya untuk satu perintah
APP_ENV=Staging bash -c 'echo "sekali: $APP_ENV"'
echo "induk : $APP_ENV"
