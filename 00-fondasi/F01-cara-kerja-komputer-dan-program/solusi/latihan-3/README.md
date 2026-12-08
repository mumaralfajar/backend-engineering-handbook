# Solusi Latihan 3 · Memotong teks sesuai batas byte

Jawaban untuk Latihan 3 di [materi modul](../../README.md).

## Prasyarat

Node.js 26.x (`node --version`). Tidak ada dependency.

## Menguji

Jalankan dari folder ini:

```powershell
node --test
```

Hasil yang diharapkan: ringkasan berisi `pass 2` dan `fail 0`.

## Kenapa solusinya begini

- Memotong `Buffer` di byte ke-N bisa membelah karakter. Karena itu kita menambah karakter utuh satu per satu sampai batas terlampaui.
- `for...of` pada string berjalan per code point. Perulangan dengan indeks `teks[i]` berjalan per unit UTF-16 dan bisa membelah emoji.
- `break` (bukan `continue`) menjaga hasil tetap berupa awalan dari teks asli.
- `isWellFormed()` di test memastikan tidak ada surrogate yang tertinggal sendirian.
- Keterbatasan: satu "huruf" yang terlihat di layar bisa terdiri dari beberapa code point, misalnya huruf dengan tanda aksen terpisah atau emoji gabungan. Solusi ini bisa memisahkan gabungan seperti itu. Untuk memotong per huruf tampak, pakai `Intl.Segmenter`.
