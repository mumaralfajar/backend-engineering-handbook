# Solusi · Latihan 4 · Pengarah Pesan Gagal ke DLQ

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\dlq-router.test.ts
```

## Kenapa solusinya begini

- Memisahkan pesan cacat ke DLQ mencegah antrean utama terjebak dalam loop error tanpa henti.
- Berkas: `dlq-router.test.ts`.
