# Solusi · F05 · Latihan 3 · Cursor pagination berdasarkan harga

Jawaban Latihan 3 di [materi modul ini](../../README.md).

## Prasyarat

Node.js 26.x (`node --version`). Tanpa package pihak ketiga. Memakai kode dari `../../kode/src/`.

## Menguji

Dari folder ini:

```powershell
npm test
```

Hasil yang diharapkan: `pass 3` dan `fail 0`.

## Kenapa solusinya begini

- Kunci urutan `(priceIdr, id)` unik. Dengan harga saja, produk berharga sama bisa hilang di batas halaman.
- Cursor menyimpan nilai kunci, bukan nomor posisi, sehingga tetap berlaku walau baris acuannya sudah dihapus.
- Produk baru yang harganya di bawah posisi cursor tidak muncul di penelusuran yang sedang berjalan. Itu konsekuensi wajar, bukan bug.
- Bila harga sebuah produk berubah di tengah penelusuran, produk itu masih bisa muncul dua kali atau terlewat. Cursor paling stabil bila kunci urutnya tidak pernah berubah.
- Route ini menggantikan daftar bawaan sepenuhnya, termasuk filternya. Di API sungguhan, filter harus tetap didukung dan ikut diterapkan di setiap halaman.
