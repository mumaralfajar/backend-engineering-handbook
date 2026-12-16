# Solusi · Latihan 2 · Pengecek Idempotency Key

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Menyimpan hash payload pada entri `Idempotency-Key` membedakan replay aman dari konflik payload.
- Berkas: `IdempotencyChecker.java`.
