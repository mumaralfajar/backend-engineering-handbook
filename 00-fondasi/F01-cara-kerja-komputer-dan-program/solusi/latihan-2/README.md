# Solusi Latihan 2 · Encoder UTF-8 untuk satu code point

Jawaban untuk Latihan 2 di [materi modul](../../README.md).

## Prasyarat

Node.js 26.x (`node --version`). Tidak ada dependency.

## Menguji

Jalankan dari folder ini:

```powershell
node --test
```

Hasil yang diharapkan: ringkasan berisi `pass 2` dan `fail 0`.

## Kenapa solusinya begini

- `cp >> geser` menggeser bit ke kanan, dan `& 0b00111111` mengambil 6 bit paling kanan. Itulah isi satu byte lanjutan.
- `|` menempelkan awalan (`10`, `110`, `1110`, `11110`) ke bit data.
- Rentang `U+D800` sampai `U+DFFF` ditolak karena RFC 3629 melarangnya di UTF-8. Angka di rentang itu dipakai UTF-16 sebagai pasangan surrogate.
- Test membandingkan dengan `TextEncoder` tepat di batas rentang, karena kesalahan `<` versus `<=` hanya muncul di sana.
- Di kode production, pakai `TextEncoder` atau `Buffer`. Encoder ini ditulis untuk belajar.
