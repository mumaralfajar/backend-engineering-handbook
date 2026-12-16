# Solusi · Latihan 4 · Kalkulator Exponential Backoff Retry

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet run .\RetryBackoff.cs
```

## Kenapa solusinya begini

- Jeda eksponensial yang dibatasi `maxDelayMs` mencegah retry storm ke SQL Server saat terjadi transient error.
- Berkas: `RetryBackoff.cs`.
