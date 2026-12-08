# Solusi Latihan 1 · Filter Cabang Bank Kenari (Package-by-Feature)

## Kenapa solusi ini didesain demikian

1. Seluruh kode fitur cabang (`BranchRecord`, `BranchController`, plus slice test `BranchControllerWebTest`) dikelompokkan di dalam satu package `branch` agar tim tidak perlu berpindah-pindah folder teknis.
2. Parameter query `@RequestParam(required = false) String timeZone` memungkinkan endpoint `GET /api/v1/branches` melayani dua skenario sekaligus: menampilkan semua cabang saat kosong, atau menyaring zona waktu (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) secara case-insensitive.

## Cara menguji

```powershell
mvn -B test
```
