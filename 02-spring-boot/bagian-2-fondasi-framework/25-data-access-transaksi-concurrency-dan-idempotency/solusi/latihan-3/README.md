# Solusi · Latihan 3 · Urutan Lock Rekening Anti-Deadlock

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Mengunci rekening pengirim dan penerima berdasarkan urutan leksikografis ID menghilangkan siklus tunggu antartransaksi.
- Berkas: `AccountLockOrder.java`.
