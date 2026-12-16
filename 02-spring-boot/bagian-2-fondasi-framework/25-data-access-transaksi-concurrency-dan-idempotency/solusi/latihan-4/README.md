# Solusi · Latihan 4 · Validator Saldo Atomik

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Melempar `RuntimeException` sebelum commit membuat `@Transactional` otomatis melakukan rollback penuh.
- Berkas: `AtomicBalanceCheck.java`.
