# Solusi Latihan 1 · Konversi basis tanpa bantuan bawaan

Jawaban untuk Latihan 1 di [materi modul](../../README.md).

## Prasyarat

Node.js 26.x (`node --version`). Tidak ada dependency.

## Menguji

Jalankan dari folder ini:

```powershell
node --test
```

Hasil yang diharapkan: ringkasan berisi `pass 2` dan `fail 0`.

## Kenapa solusinya begini

- `dariDesimal` memakai pembagian berulang karena sisa bagi terakhir selalu menjadi digit paling kanan. Karena itu digit baru ditempel di **depan** hasil.
- `do ... while` dipakai agar nilai `0` tetap menghasilkan `"0"`, bukan string kosong.
- `keDesimal` membaca dari kiri: setiap digit baru menggeser nilai lama satu posisi (dikali basis).
- Input tidak sah ditolak dengan exception. Mengembalikan `0` atau `NaN` diam-diam membuat kesalahan baru ketahuan jauh dari sumbernya.
- Satu function dipakai untuk basis 2 dan 16 karena aturannya sama; yang berbeda hanya angka basisnya.
