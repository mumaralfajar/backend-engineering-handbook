# Solusi Latihan 4 · Interpreter dan compiler mini

Jawaban untuk Latihan 4 di [materi modul](../../README.md).

## Prasyarat

Node.js 26.x (`node --version`). Tidak ada dependency.

## Menguji

Jalankan dari folder ini:

```powershell
node --test
```

Hasil yang diharapkan: ringkasan berisi `pass 3` dan `fail 0`.

## Kenapa solusinya begini

- Notasi postfix dipilih karena tidak butuh tanda kurung atau aturan prioritas operator. Satu stack sudah cukup, sehingga fokusnya tetap pada perbedaan interpreter dan compiler.
- `interpretasi` mengulang pekerjaan membaca teks di setiap pemanggilan.
- `kompilasi` membaca teks sekali dan menyusun function bertingkat. Pemanggilan berikutnya tidak menyentuh teks lagi.
- Kesalahan struktur (operand kurang) ditemukan saat kompilasi. Variabel yang tidak ada baru ketahuan saat program dijalankan, karena nilainya memang baru ada saat itu. Ini gambaran kecil dari compile-time error dan runtime error.
- "Compiler" ini menghasilkan function JavaScript, bukan machine code. Compiler sungguhan juga menerjemahkan ke bentuk lain, hanya target dan optimasinya jauh lebih rumit.
- `eval` dan `new Function` sengaja tidak dipakai: menjalankan teks dari pengguna sebagai kode adalah celah keamanan.
- Setiap token diperiksa lebih dulu. Tanpa pemeriksaan ini, teks kosong atau `2.5` dianggap nama variabel, sehingga `kompilasi` menerimanya tanpa keluhan.
- `Object.hasOwn` dipakai agar nama seperti `toString` tidak dianggap variabel atau operator yang sah.
