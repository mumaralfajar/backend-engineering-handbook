# Solusi · Latihan 1 · Sesi, rate limit, dan peringkat di Redis

Jawaban Latihan 1 di [materi modul](../../README.md).

## Prasyarat

Container `belajar-f07-redis` berjalan (lihat [kode/README.md](../../kode/README.md)).

## Menjalankan

Dari folder ini, dengan PowerShell 7. Skrip diawali `FLUSHDB`, yang menghapus semua key.

```powershell
Get-Content ./sesi-dan-rate-limit.redis | Where-Object { $_ -and $_ -notmatch '^#' } | docker exec -i belajar-f07-redis redis-cli --no-raw
```

## Menguji

Periksa hal berikut di keluarannya. Angka TTL boleh sedikit lebih kecil.

- `HGET` mengembalikan `"Siti"`, lalu `TTL` sesi `(integer) 1800`.
- Paket rate limit kedua menghasilkan `(integer) 2` untuk `INCR` dan `(integer) 0` untuk `EXPIRE ... NX` (TTL tidak dipasang ulang).
- `INCR` terakhir menghasilkan `(integer) 6`, lalu `TTL` `(integer) 60` atau sedikit di bawahnya.
- Peringkat: `MN-03` 24, `MS-02` 19, `HS-04` 11.
- Setelah `DEL`, `EXISTS` mengembalikan `(integer) 0`.

## Kenapa solusinya begini

- **Hash untuk sesi** karena setiap field bisa dibaca atau diubah sendiri tanpa mem-parse JSON.
- **`MULTI` ... `EXEC`** menjalankan `HSET` dan `EXPIRE` sebagai satu paket tanpa disela client lain, sehingga tidak ada sesi tanpa umur akibat aplikasi mati di antara dua perintah.
- **`EXPIRE ... NX`** hanya memasang TTL bila belum ada. Aplikasi bisa mengirim pasangan `INCR` + `EXPIRE NX` di setiap request tanpa memperpanjang jendela 60 detik. Opsi ini tersedia sejak Redis 7.0.
- Pola ini disebut fixed window. Kelemahannya: pengguna bisa mengirim lima request di akhir satu jendela dan lima lagi di awal jendela berikutnya. Skrip ini juga hanya menghitung; menolak request keenam adalah tugas aplikasi.

## Versi dependency

Redis 7.4 (image `redis:7-alpine`).
