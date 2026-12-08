# Solusi · Modul F08 · Latihan 1 · Kapan data hilang

Jawaban untuk Latihan 1 di [materi modul](../../README.md).

## Prasyarat

Docker Desktop berjalan, dan image `f08-web:1.0` sudah di-build dari folder `kode/` (`docker build -t f08-web:1.0 .`).

## Menjalankan dan menguji

Dari folder ini:

```powershell
.\jalankan.ps1
```

Script memakai port 18081, membuat container `f08-latihan-1` dan volume `f08-latihan-1-data`, lalu menghapus keduanya. Bila script gagal di tengah jalan, hapus dengan `docker rm -f f08-latihan-1` dan `docker volume rm f08-latihan-1-data`.

Hasil yang diharapkan (ID host akan berbeda di mesin Anda):

```text
== Tanpa volume ==
Halo dari container | kunjungan ke-1 | host 90b488e3babe
Halo dari container | kunjungan ke-2 | host 90b488e3babe
Halo dari container | kunjungan ke-1 | host d32fb3ffc5da
== Dengan named volume ==
Halo dari container | kunjungan ke-1 | host 6a84ff7da3c2
Halo dari container | kunjungan ke-2 | host 5573e7488fe0
```

## Kenapa solusinya begini

`stop` dan `start` mempertahankan container, termasuk writable layer-nya, sehingga angka berlanjut. `rm` membuang writable layer, sehingga container baru mulai dari isi image. Dengan volume, file hitungan berada di luar container, sehingga ID host berubah tetapi angkanya berlanjut. ID host yang berbeda adalah bukti bahwa container-nya memang baru.
