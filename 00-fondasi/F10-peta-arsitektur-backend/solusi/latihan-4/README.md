# Solusi · Latihan 4 · Consumer yang idempotent

Jawaban untuk Latihan 4 di [materi modul F10](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x | `node --version` |

## Menguji

```powershell
node --test
```

Hasil yang diharapkan: `pass 3` dan `fail 0`.

## Kenapa solusinya begini

- Kuncinya ID message yang **tetap sama** pada setiap pengiriman ulang. ID yang dibuat baru oleh consumer tidak berguna.
- `claim` memeriksa dan menandai dalam satu operasi. Kalau dipisah menjadi "cek dulu, tandai setelah kirim", dua pengiriman bersamaan bisa sama-sama lolos pemeriksaan. Di database, `claim` biasanya berupa `INSERT` ke tabel ber-unique constraint.
- Klaim dilepas bila pengiriman gagal, supaya retry tidak dianggap duplikat.

## Batas solusi ini

- Bila proses mati **setelah** klaim tetapi **sebelum** email terkirim, `release` tidak pernah jalan dan email itu hilang. Bila sebaliknya klaim dicatat setelah kirim, yang terjadi email ganda. Database dan server email tidak berbagi satu transaksi, jadi Anda memilih risiko mana yang lebih bisa diterima, atau memakai idempotency key bila penyedia email mendukungnya.
- Duplikat yang datang saat pengiriman pertama masih berjalan langsung di-ack. Bila pengiriman pertama kemudian gagal, hanya delivery pertama yang tersisa untuk di-retry. Implementasi yang lebih matang menyimpan status `sedang diproses` dengan batas waktu.
- Store di memory hilang saat restart. Di aplikasi nyata catatan ini harus persisten.
