# Solusi · Latihan 3 · State Machine Circuit Breaker

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\circuit-breaker.test.ts
```

## Kenapa solusinya begini

- Memodelkan transisi `CLOSED` -> `OPEN` -> `HALF_OPEN` -> `CLOSED` agar sistem gagal cepat saat layanan eksternal down dan menguji pemulihan setelah cooldown.
- Berkas: `circuit-breaker.test.ts`.
