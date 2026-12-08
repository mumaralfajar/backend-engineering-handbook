# Solusi · Latihan 4 · Failover load balancer

Jawaban untuk Latihan 4 di [materi modul](../../README.md).

## Menjalankan dan menguji

Dari folder ini (butuh Node.js 26, tanpa `npm install`):

```powershell
npm start   # proxy di http://localhost:8080, backend 4001 sengaja mati
npm test
```

Hasil yang diharapkan: 4 test lulus, 0 gagal.

## Kenapa solusinya begini

- **Hanya `GET` dan `HEAD` yang diulang.** Saat koneksi putus, proxy tidak selalu tahu apakah backend sudah memproses request. Mengulang `POST` bisa membuat data ganda. `PUT` dan `DELETE` secara semantik idempotent, tetapi solusi ini sengaja konservatif: body yang sudah dialirkan harus disimpan dulu agar bisa dikirim ulang.
- **Ada batas waktu.** Backend mati cepat ketahuan (`ECONNREFUSED`), tetapi backend yang menggantung tidak menghasilkan error apa pun tanpa timeout.
- **Percobaan dibatasi sebanyak jumlah backend**, agar tidak berputar tanpa akhir.

Keterbatasan: backend mati tetap dicoba setiap gilirannya. Load balancer sungguhan menandainya tidak sehat lewat health check. Header hop-by-hop (header yang hanya berlaku untuk satu koneksi) dan `X-Forwarded-*` tidak ditangani agar fokus pada failover.

Dengan `npm start`, `curl.exe http://localhost:8080/` selalu dijawab backend yang hidup. `curl.exe -X POST http://localhost:8080/` bisa berhasil atau mendapat `Bad Gateway`, tergantung giliran backend.

## Versi dependency

Tidak ada package pihak ketiga.
