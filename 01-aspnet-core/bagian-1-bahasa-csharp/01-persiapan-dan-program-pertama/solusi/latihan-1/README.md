# Solusi · Latihan 1 · File-based app kartu stok

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Prasyarat

.NET 10 SDK (`dotnet --version` menunjukkan `10.0.x`).

## Menjalankan dan menguji

```powershell
dotnet run .\KartuStok.cs
```

Hasil yang diharapkan:

```text
SKU    : JRF-KRS-01
Item   : Kursi Makan Jati
Lokasi : Gudang Jepara
Stok   : 4 unit [KRITIS]
```

## Kenapa solusinya begini

- **Memakai file-based app (`.cs` tunggal)** karena tugasnya hanya skrip kecil inspeksi satu kartu stok, sehingga belum memerlukan file `.csproj`.
- **Directive `#:property`** tetap ditulis di paling atas agar `Nullable=enable` dan `ImplicitUsings=enable` aktif konsisten dengan project standar .NET 10.

## Versi dependency

Memakai library dasar bawaan .NET 10 (`net10.0`).
