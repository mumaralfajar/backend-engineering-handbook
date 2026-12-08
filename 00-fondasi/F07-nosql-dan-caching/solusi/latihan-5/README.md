# Solusi · Latihan 5 · Race antara pembacaan lambat dan invalidasi

Jawaban Latihan 5 di [materi modul](../../README.md).

## Prasyarat

Node.js 26.x. Tidak perlu Docker.

## Menjalankan

Solusi ini berupa service dan test, tanpa program demo; menjalankannya berarti menjalankan test.

## Menguji

Dari folder ini:

```powershell
node --test
```

Hasil yang diharapkan:

```text
ℹ tests 2
ℹ pass 2
ℹ fail 0
```

## Kenapa solusinya begini

- **Test dibuat deterministik.** `SlowFirstReadRepository` menahan hasil pembacaan pertama sampai `release()` dipanggil, sehingga urutan kejadian tidak bergantung pada keberuntungan timing.
- **Buktikan test bisa gagal:** ganti sementara `product !== null && unchanged` menjadi `product !== null`, jalankan test, lihat satu test gagal, lalu kembalikan.
- **Nomor generasi** mendeteksi bahwa key diinvalidasi selagi dibaca. Hasil yang mungkin basi tetap dikembalikan ke pemanggil lama, tetapi tidak disimpan.
- **Keterbatasan:** hitungan generasi hidup di memori satu proses. Instance lain tidak mengetahuinya, jadi dengan cache bersama seperti Redis pemeriksaan harus dilakukan di sisi Redis (misalnya dengan `WATCH` atau script) atau memakai nomor versi dari database. TTL tetap menjadi jaring pengaman. `Map` generasi di sini juga tidak pernah dibersihkan.

## Versi dependency

Tidak ada package pihak ketiga.
