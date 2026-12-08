# Solusi · F05 · Latihan 1 · Merancang ulang URI

Jawaban Latihan 1 di [materi modul ini](../../README.md).

## Prasyarat

Node.js 26.x (`node --version`). Tanpa package pihak ketiga.

## Menguji

Dari folder ini:

```powershell
npm test
```

Hasil yang diharapkan: `pass 5` dan `fail 0`.

## Kenapa solusinya begini

- Kata kerja di URI hilang karena method sudah menyatakannya: `/createBook` dan `/getAllBooks` menjadi satu path `/v1/books`.
- `?id=7` menjadi `/v1/books/{bookId}`: ID adalah identitas resource, bukan filter.
- Ganti judul memakai `PATCH` karena hanya sebagian field yang berubah.
- Hapus memakai `DELETE`. Versi lama dengan `GET` melanggar sifat safe.
- Pengembalian dimodelkan sebagai resource `returns` milik sebuah peminjaman, karena punya data sendiri (waktu, kondisi buku, denda). `POST /v1/returns` dengan `loanId` di body juga sah; sesuaikan konsistensinya dengan API Anda.

Test hanya memeriksa aturan mekanis. Ia tidak bisa menilai apakah nama resource-nya masuk akal, dan aturan "segmen harus berakhiran s" khusus untuk kata bahasa Inggris di soal ini.
