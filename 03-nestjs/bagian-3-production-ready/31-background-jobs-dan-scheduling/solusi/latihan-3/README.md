# Solusi · Latihan 3 · Pembatalan Delayed Job saat Reschedule

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\delayed-job-cancel.test.ts
```

## Kenapa solusinya begini

- Memberi `jobId` deterministik `reminder:${bookingId}` memudahkan penghapusan pengingat lama begitu pelanggan melakukan reschedule.
- Berkas: `delayed-job-cancel.test.ts`.
