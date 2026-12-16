# Solusi · Latihan 2 · Idempotency Guard Berbasis Hash Payload

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet run .\IdempotencyGuard.cs
```

## Kenapa solusinya begini

- Menyimpan pasangan `(Key, PayloadHash)` membedakan replay aman (`200`) dari penyalahgunaan key dengan payload berbeda (`409`).
- Berkas: `IdempotencyGuard.cs`.
