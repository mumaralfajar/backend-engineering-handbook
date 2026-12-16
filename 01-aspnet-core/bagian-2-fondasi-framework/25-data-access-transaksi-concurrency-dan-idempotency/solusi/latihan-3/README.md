# Solusi · Latihan 3 · Lock Ordering Anti-Deadlock

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet run .\LockOrdering.cs
```

## Kenapa solusinya begini

- Mengurutkan dua ID resource secara leksikografis memastikan dua transaksi berlawanan arah (`A->B` dan `B->A`) selalu mengunci dalam urutan identik sehingga deadlock tidak terjadi.
- Berkas: `LockOrdering.cs`.
