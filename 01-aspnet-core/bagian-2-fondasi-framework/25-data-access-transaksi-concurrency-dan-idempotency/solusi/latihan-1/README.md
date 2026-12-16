# Solusi · Latihan 1 · Validator Optimistic Concurrency Token

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet run .\OptimisticTokenValidator.cs
```

## Kenapa solusinya begini

- Membandingkan versi yang diharapkan client dengan versi tersimpan sebelum mutasi sehingga pembaruan berbasis data usang langsung ditolak (`409`).
- Berkas: `OptimisticTokenValidator.cs`.
