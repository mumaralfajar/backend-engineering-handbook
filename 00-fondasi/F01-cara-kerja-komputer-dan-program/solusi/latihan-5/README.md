# Solusi Latihan 5 · Menghitung prima dengan banyak worker

Jawaban untuk Latihan 5 di [materi modul](../../README.md).

## Prasyarat

Node.js 26.x (`node --version`). Tidak ada dependency.

## Menjalankan

Dari folder ini:

```powershell
node ukur.mjs
```

Contoh hasil (angka waktu berbeda di setiap komputer):

```text
thread yang bisa berjalan bersamaan: 12
worker=1: 348513 prima, 1477 ms
worker=2: 348513 prima, 804 ms
worker=4: 348513 prima, 659 ms
worker=8: 348513 prima, 397 ms
```

## Menguji

```powershell
node --test
```

Hasil yang diharapkan: ringkasan berisi `pass 2` dan `fail 0`.

## Kenapa solusinya begini

- Setiap worker menghitung bagiannya sendiri dan hanya mengirim satu angka. Tanpa memory bersama, tidak mungkin ada race condition.
- Pembagian per blok 1.000 angka secara bergiliran membuat beban seimbang. Membagi rentang menjadi N potongan besar membuat worker terakhir paling berat, karena angka besar lebih mahal diperiksa. Membagi "angka ke-i, i+N, ..." juga buruk: dengan 2 worker, satu worker hanya mendapat bilangan genap yang selesai seketika.
- Waktu tidak turun sebanding dengan jumlah worker. Membuat worker punya biaya, jumlah core terbatas, dan core di sebagian CPU tidak sama cepat.
- Test tidak memeriksa waktu. Hasil pengukuran waktu terlalu bergantung pada mesin sehingga test-nya akan sering gagal tanpa sebab.
- Di aplikasi server, jangan membuat worker baru untuk setiap request. Pakai sekumpulan worker yang dipakai ulang (worker pool).
