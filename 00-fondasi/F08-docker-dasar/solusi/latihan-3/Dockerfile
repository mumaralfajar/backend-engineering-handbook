# File: solusi/latihan-3/Dockerfile
ARG BASE_IMAGE=alpine:3.24.4
FROM ${BASE_IMAGE}
WORKDIR /app
# 1. Salin hanya file yang dibutuhkan langkah lambat.
COPY daftar-alat.txt ./
RUN sleep 5 && wc -l < daftar-alat.txt > jumlah-alat.txt
# 2. Kode yang sering berubah disalin paling akhir.
COPY app.sh ./
CMD ["sh", "app.sh"]
