# Solusi · Latihan 3 · Consumer Idempotent berbasis `eventId`

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\idempotent-consumer.test.ts
```

## Kenapa solusinya begini

- Mencatat setiap `eventId` yang sudah diproses untuk menjamin duplikasi pengiriman *at-least-once* tidak menghasilkan efek samping ganda.
- Berkas: `idempotent-consumer.test.ts`.
