# Solusi · Modul F08 · Latihan 4 · Service cadangan dengan profile

Jawaban untuk Latihan 4 di [materi modul](../../README.md).

## Prasyarat

Docker Desktop berjalan, port 18084 kosong. Image `web` di-build dari `../../kode`.

## Menjalankan dan menguji

Dari folder ini:

```powershell
docker compose up -d --build
curl.exe -s http://localhost:18084/
curl.exe -s http://localhost:18084/
docker compose ps --services
docker compose run --rm cadangan
Get-Content .\hasil\kunjungan.txt
```

`ps --services` hanya menampilkan `web`, dan `Get-Content` menampilkan `2`.

Bersihkan (menghapus container, network, volume, dan image milik project latihan ini):

```powershell
docker compose --profile cadangan down -v --rmi local
```

## Kenapa solusinya begini

- `profiles: [cadangan]` membuat job tidak ikut `up`. Menyebut nama service di `docker compose run` tetap menjalankannya.
- Volume dipasang `:ro` pada `cadangan`, sehingga job yang salah tulis tidak bisa merusak data sumber.
- Hasil cadangan ditulis ke bind mount agar bisa dibuka dari Windows, dan `hasil/` masuk `.gitignore`.
- Menyalin file cukup untuk data mainan ini. Database tidak boleh dicadangkan dengan menyalin file yang sedang dipakai; gunakan alat resminya, misalnya `pg_dump` untuk PostgreSQL.
