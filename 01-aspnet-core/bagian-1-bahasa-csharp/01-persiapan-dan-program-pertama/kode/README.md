# Kode · Modul 01 · Persiapan & program pertama

Project contoh untuk [materi modul ini](../README.md). Domain contoh mengikuti konteks furnitur dan gudang (PT Jati Rekaan Furnitama).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.x LTS | `dotnet --version` |

Tidak ada package eksternal atau service Docker yang dibutuhkan untuk modul ini.

## Menjalankan

### 1. File-based app (satu file `.cs`)

```powershell
dotnet run .\file-based\cek-stok.cs
```

### 2. Project dengan top-level statements

```powershell
dotnet build .\gudang-top-level\Belajar.Persiapan.csproj
dotnet run --project .\gudang-top-level\Belajar.Persiapan.csproj -- "Gudang Surabaya"
```

### 3. Project dengan method `Main` eksplisit

```powershell
dotnet run --project .\gudang-main-eksplisit\Belajar.PersiapanEksplisit.csproj -- jpr-01
```

## Menguji

Skrip `uji.ps1` mem-build dan menguji ketiga contoh di `kode/` serta keempat project di `solusi/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
LULUS  kode/file-based/cek-stok.cs
LULUS  kode/gudang-top-level
LULUS  kode/gudang-main-eksplisit (sukses & exit 1)
LULUS  solusi/latihan-1 (KartuStok.cs)
LULUS  solusi/latihan-2 (CekRestock)
LULUS  solusi/latihan-3 (RingkasanGudang)
LULUS  solusi/latihan-4 (ValidasiPo)
SEMUA LULUS (7/7 pemeriksaan Modul 01 C#).
```

## Struktur

```text
kode/
├── README.md
├── uji.ps1
├── file-based/
│   └── cek-stok.cs
├── gudang-top-level/
│   ├── Belajar.Persiapan.csproj
│   └── Program.cs
└── gudang-main-eksplisit/
    ├── Belajar.PersiapanEksplisit.csproj
    └── Program.cs
```

## Versi dependency

Modul ini hanya memakai base class library bawaan .NET 10 tanpa package NuGet tambahan.
