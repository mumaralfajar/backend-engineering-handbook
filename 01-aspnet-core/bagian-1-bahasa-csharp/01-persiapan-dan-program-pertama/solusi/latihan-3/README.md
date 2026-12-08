# Solusi · Latihan 3 · Multi-file dan `Main` eksplisit

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Prasyarat

.NET 10 SDK (`dotnet --version` menunjukkan `10.0.x`).

## Menjalankan dan menguji

```powershell
dotnet run --project .\RingkasanGudang.csproj -- jpr-01
```

## Kenapa solusinya begini

- **Memisahkan `Gudang.cs` dan `Program.cs`** menjaga entrypoint tetap fokus pada baca argumen, konversi zona waktu, dan mencetak keluaran, sementara data gudang berada di tipe tersendiri.
- **Namespace `Belajar.SolusiLatihan3`** dengan `internal static class Program` mencerminkan struktur project multi-file standar yang siap tumbuh ke tahap backend API.
- **Konversi dari `DateTimeOffset.UtcNow` ke `Asia/Jakarta`** mengikuti aturan standar backend: simpan dan hitung di UTC, konversi ke WIB hanya ketika ditampilkan.

## Versi dependency

Memakai library dasar bawaan .NET 10 (`net10.0`).
