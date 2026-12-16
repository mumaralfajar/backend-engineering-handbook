# Solusi · Latihan 2 · Outbox Relay Worker

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\outbox-relay.test.ts
```

## Kenapa solusinya begini

- Relay hanya memproses baris berstatus `PENDING` dan menandainya `PUBLISHED` agar pemanggilan berikutnya tidak mengirim ulang event yang sudah sukses terkirim.
- Berkas: `outbox-relay.test.ts`.
