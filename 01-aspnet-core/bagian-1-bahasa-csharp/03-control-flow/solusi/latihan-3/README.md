# Solusi · Latihan 3 · Refactor Nested `if` Menjadi Guard Clause (C#)

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run --project .\RefactorGuardClause.csproj -- AKTIF 8 7500000 true
dotnet run --project .\RefactorGuardClause.csproj -- SUSPENDED 10 9000000 true
```

## Kenapa solusinya begini

- **Setiap kondisi penolakan langsung `return` lebih awal** sehingga kasus normal (`DISKON_15_PERSEN_TUNAI`) berada di tingkat indentasi dasar tanpa blok `else` bertumpuk.
