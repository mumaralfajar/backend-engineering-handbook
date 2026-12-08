# File: solusi/latihan-2/Dockerfile
# Menumpang di image dari kode/, hanya mengganti handler.sh.
ARG APP_IMAGE=f08-web:1.0
FROM ${APP_IMAGE}
COPY --chmod=0755 handler.sh /app/handler.sh
