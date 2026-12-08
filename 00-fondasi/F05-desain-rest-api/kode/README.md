# Kode · F05 · Desain REST API

Project contoh untuk [materi modul ini](../README.md): mock REST API toko tanpa dependency, dengan filtering, sorting, offset dan cursor pagination, Problem Details (RFC 9457), idempotency key, ETag, file `.http`, dan dokumen OpenAPI. Semua data fiktif.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x | `node --version` |
| PowerShell | 7.x | `$PSVersionTable.PSVersion` |
| Extension REST Client (opsional, untuk `requests.http`) | — | panel Extensions di VS Code |

Tidak perlu `npm install`, Docker, atau service dari `infra/`.

## Menjalankan

```powershell
npm start
npm run demo:pagination
```

Server mendengarkan di `127.0.0.1:3000`. Ganti port dengan `$env:PORT = '3100'; npm start`. Data ada di memory dan kembali ke awal setiap restart.

## Menguji

```powershell
npm test
```

Hasil yang diharapkan (ringkasan akhir):

```text
ℹ tests 17
ℹ suites 6
ℹ pass 17
ℹ fail 0
```

## Endpoint

| Method dan path | Catatan |
|---|---|
| `GET /v1/products` | `category`, `maxPrice`, `sort`, `limit`, `offset` |
| `GET /v1/products/{id}` | mengirim `ETag`, mendukung `If-None-Match` |
| `PATCH /v1/products/{id}` | JSON Merge Patch, wajib `If-Match` |
| `DELETE /v1/products/{id}` | `204`, lalu `404` bila diulang |
| `GET /v1/orders` | cursor pagination: `limit`, `after` |
| `POST /v1/orders` | wajib `Idempotency-Key` |
| `GET /v1/orders/{id}` | satu pesanan |

## Struktur

```text
kode/
├── src/
│   ├── app.mjs            # routing dan penanganan error
│   ├── server.mjs         # titik masuk
│   ├── problem.mjs        # Problem Details
│   ├── http-utils.mjs     # baca dan kirim JSON
│   ├── etag.mjs
│   ├── pagination.mjs
│   ├── idempotency.mjs
│   ├── store.mjs          # data fiktif di memory
│   └── routes/            # products.mjs, orders.mjs
├── test/api.test.mjs
├── demo/pagination-drift.mjs
├── contoh/                # body untuk curl.exe
├── requests.http
├── openapi.yaml
└── package.json
```

## Versi dependency

Tidak ada package pihak ketiga. Hanya modul bawaan Node.js 26 (`node:http`, `node:crypto`, `node:test`).
