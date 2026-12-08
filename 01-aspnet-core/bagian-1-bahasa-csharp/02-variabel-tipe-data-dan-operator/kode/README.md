# Kode · Modul 02 · Variabel, tipe data & operator (C#)

Folder ini berisi dua project console .NET 10 yang bisa langsung di-build dan dijalankan untuk mempraktikkan tipe data, memori stack/heap, `var`, `TryParse`, operator, serta interpolasi string.

## Struktur berkas

- `konsep-memori/` — demonstrasi `const` vs `readonly`, 7 tipe bawaan, presisi `decimal` vs `double`, value type vs reference type, immutability `string`, `var`, dan `checked`.
- `kalkulator-pesanan/` — kalkulator pesanan PT Jati Rekaan Furnitama dengan input CLI atau `Console.ReadLine()`, validasi `TryParse`, operator `??` dan `??=`, serta raw string literal.
- `uji.ps1` — skrip pengujian otomatis yang mem-build dan menguji seluruh folder `kode/` dan `solusi/`.

## Menjalankan di terminal

```powershell
dotnet run --project .\konsep-memori\KonsepMemori.csproj
dotnet run --project .\kalkulator-pesanan\KalkulatorPesanan.csproj -- "Lemari Jati 3 Pintu" 2 3500000 250000
```

Atau jalankan dalam mode interaktif (`Console.ReadLine`) dengan mengetik tanpa argumen:

```powershell
dotnet run --project .\kalkulator-pesanan\KalkulatorPesanan.csproj
```

Untuk memverifikasi semua contoh kode sekaligus seluruh solusi latihan:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
