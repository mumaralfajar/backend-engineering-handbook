# Kode · Modul F07 · NoSQL & caching

Project contoh untuk [materi modul ini](../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x | `node --version` |
| Docker Desktop | berjalan | `docker info` |
| Image `redis:7-alpine` dan `mongo:7` | diuji: Redis 7.4.6, MongoDB 7.0.25, mongosh 2.5.8 | diunduh otomatis oleh `docker run` |

Service `infra/` tidak dipakai. Jalankan container latihan tersendiri (tanpa port yang dibuka ke Windows):

```powershell
docker run -d --name belajar-f07-redis redis:7-alpine
docker run -d --name belajar-f07-mongo mongo:7
```

## Menjalankan

Semua perintah dijalankan dari folder `kode/` dengan PowerShell 7. Skrip Redis diawali `FLUSHDB` (menghapus semua key), jadi jalankan hanya di container latihan.

```powershell
node demo.mjs

# Redis
Get-Content ./redis/dasar.redis | Where-Object { $_ -and $_ -notmatch '^#' } | docker exec -i belajar-f07-redis redis-cli --no-raw

# MongoDB
docker cp ./mongo/dasar.js belajar-f07-mongo:/tmp/dasar.js
docker exec belajar-f07-mongo mongosh --quiet /tmp/dasar.js
docker cp ./mongo/lost-update.js belajar-f07-mongo:/tmp/lost-update.js
docker exec belajar-f07-mongo mongosh --quiet /tmp/lost-update.js
```

Di bash, ganti baris Redis dengan:

```bash
grep -v -e '^#' -e '^$' redis/dasar.redis | docker exec -i belajar-f07-redis redis-cli --no-raw
```

## Menguji

```powershell
node --test
```

Hasil yang diharapkan (ringkasan di akhir keluaran):

```text
ℹ tests 9
ℹ pass 9
ℹ fail 0
```

Empat baris terakhir `dasar.js`:

```text
tanpa index: COLLSCAN
dengan index: FETCH <- IXSCAN
produk tanpa field stock: 1
ditolak: Document failed validation
```

Keluaran `lost-update.js`:

```text
salah, sisa stok: 6
benar, sisa stok: 3
```

Setelah selesai:

```powershell
docker rm -f -v belajar-f07-redis belajar-f07-mongo
```

## Struktur

```text
kode/
├── package.json
├── demo.mjs                    # dua instance aplikasi dengan cache lokal
├── src/
│   ├── ttl-cache.mjs           # cache in-memory dengan TTL, jam bisa di-inject
│   ├── product-repository.mjs  # pengganti database, menghitung jumlah baca
│   └── product-service.mjs     # cache-aside, invalidasi, write-through
├── test/
├── redis/dasar.redis
└── mongo/
    ├── dasar.js
    └── lost-update.js
```

## Versi dependency

Tidak ada package pihak ketiga. Hanya modul bawaan Node.js (`node:test`, `node:assert`).
