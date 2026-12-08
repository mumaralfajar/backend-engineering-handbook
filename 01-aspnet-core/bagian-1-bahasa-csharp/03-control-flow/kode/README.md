# Kode · Modul 03 · Control flow (C#)

Folder ini berisi project console .NET 10 untuk mempraktikkan percabangan `if/else`, ternary, `switch` statement dan `switch` expression, perulangan `for`/`foreach`/`while`/`do-while`, `break`/`continue`, serta pola guard clause.

## Struktur berkas

- `alur-pesanan/` — `ValidatorPesanan.cs` (guard clause, relational `switch` expression, `switch` statement) dan `Program.cs` (loop pemuatan truk PT Jati Rekaan Furnitama).
- `uji.ps1` — skrip pengujian otomatis yang memverifikasi seluruh `kode/` dan `solusi/latihan-1..4/`.

## Menjalankan di terminal

```powershell
dotnet run --project .\alur-pesanan\AlurPesanan.csproj -- DLR-SBY-01 Surabaya true
pwsh -NoProfile -File .\uji.ps1
```
