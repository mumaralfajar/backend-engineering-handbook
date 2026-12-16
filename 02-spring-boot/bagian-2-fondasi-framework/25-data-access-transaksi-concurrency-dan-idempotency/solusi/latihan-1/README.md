# Solusi · Latihan 1 · Validator Versi Optimistic (`@Version`)

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Memeriksa kesamaan field `@Version` sebelum mutasi mencegah *lost update* saat dua teller mengubah rekening yang sama.
- Berkas: `OptimisticVersionGuard.java`.
