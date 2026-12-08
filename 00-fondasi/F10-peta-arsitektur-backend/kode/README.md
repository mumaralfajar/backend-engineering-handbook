# Kode · Modul F10 · Peta arsitektur backend

Project contoh untuk [materi modul ini](../README.md): dua simulasi kecil tentang instance stateless dan komunikasi lewat queue. Tidak ada dependency pihak ketiga, sehingga tidak perlu `npm install`.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x | `node --version` |

Tidak ada service dari `infra/` yang perlu dijalankan. Store, queue, dan server email ditiru di memory.

## Menjalankan

```powershell
node .\src\demo-stateless.mjs
node .\src\demo-queue.mjs
```

Untuk menjalankan dua instance sebagai proses terpisah, ikuti Langkah 2 di materi.

## Menguji

```powershell
node --test
```

Hasil yang diharapkan (baris ringkasan di akhir keluaran, sebagian baris dihilangkan):

```text
ℹ tests 9
ℹ pass 9
ℹ fail 0
```

## Struktur

```text
kode/
├── package.json
├── src/
│   ├── draft-store.mjs           # penyimpanan draf booking
│   ├── draft-server.mjs          # HTTP server, store diterima dari luar
│   ├── config.mjs                # konfigurasi dari environment variable
│   ├── main.mjs                  # menjalankan satu instance
│   ├── round-robin.mjs           # peniru load balancer
│   ├── demo-stateless.mjs
│   ├── booking.mjs               # versi sync dan async
│   ├── queue.mjs                 # queue di memory dengan retry dan DLQ
│   ├── notification-handler.mjs  # bahan latihan 4
│   ├── ticket-counter.mjs        # bahan latihan 3
│   ├── fake-email.mjs
│   └── demo-queue.mjs
└── test/
```

## Batas simulasi

- "Store bersama" hanyalah satu object yang dipakai dua server **di dalam satu proses**. Dua proses terpisah membutuhkan store eksternal seperti Redis atau database.
- Queue di memory hilang saat proses berhenti, tidak punya jeda antar-retry, dan hanya melayani satu worker. Broker sungguhan menangani semua itu dengan cara yang lebih rumit.
- Server draf tidak membatasi ukuran body, tidak punya authentication, dan hanya mendengarkan di `127.0.0.1`. Jangan dipakai sebagai contoh server production.

## Versi dependency

| Package | Versi |
|---|---|
| (tidak ada) | hanya modul bawaan Node.js: `node:http`, `node:test`, `node:assert` |
