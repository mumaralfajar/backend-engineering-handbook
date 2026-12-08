# Solusi · Latihan 4 · Validasi PO dengan exit code deterministik

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Prasyarat

.NET 10 SDK (`dotnet --version` menunjukkan `10.0.x`).

## Menjalankan dan menguji

```powershell
# Mode ketat: mengembalikan exit code 2 jika ada item di bawah batas minimum
dotnet run --project .\ValidasiPo.csproj -- --ketat
$LASTEXITCODE

# Filter hanya Gudang Surabaya (aman, exit code 0)
dotnet run --project .\ValidasiPo.csproj -- --gudang Surabaya --ketat
$LASTEXITCODE
```

## Kenapa solusinya begini

- **Exit code berbeda (`0`, `1`, `2`)** memampukan skrip CI/scheduler membedakan apakah pengecekan sukses tanpa restock (`0`), gagal karena argumen salah (`1`), atau sukses memeriksa tetapi menemukan item yang perlu diterbitkan PO (`2`).
- **`TryParseArgs`** memvalidasi seluruh flag CLI lebih awal sebelum memproses data persediaan (*fail fast*).

## Versi dependency

Memakai library dasar bawaan .NET 10 (`net10.0`).
