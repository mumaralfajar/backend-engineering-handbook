# File: kode/Dockerfile
# BASE_IMAGE bisa diganti saat build: --build-arg BASE_IMAGE=...
ARG BASE_IMAGE=alpine:3.24.4
FROM ${BASE_IMAGE}

# Buat user biasa dan folder data miliknya, supaya aplikasi tidak berjalan sebagai root.
RUN addgroup -S app \
    && adduser -S -G app -u 10001 app \
    && mkdir /data \
    && chown app:app /data

WORKDIR /app
COPY --chmod=0755 app/ ./

ENV PORT=8080 \
    DATA_DIR=/data \
    SAPAAN="Halo dari container"

USER app
EXPOSE 8080

HEALTHCHECK --interval=5s --timeout=2s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/health" || exit 1

CMD ["/app/server.sh"]
