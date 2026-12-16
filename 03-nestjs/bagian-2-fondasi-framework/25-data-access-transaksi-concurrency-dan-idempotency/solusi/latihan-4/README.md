# Solusi · Latihan 4 · Evaluator Idempotency Key SHA-256

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\idempotency-sha256.test.ts
```

## Kenapa solusinya begini

- Menghitung digest SHA-256 payload untuk memastikan key yang sama tidak pernah dipakai ulang oleh payload berbeda.
- Berkas: `idempotency-sha256.test.ts`.
