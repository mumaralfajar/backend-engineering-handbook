# Solusi · Latihan 2 · Project console dengan argumen CLI

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Prasyarat

.NET 10 SDK (`dotnet --version` menunjukkan `10.0.x`).

## Menjalankan dan menguji

```powershell
dotnet run --project .\CekRestock.csproj -- 5
```

Untuk memeriksa penanganan argumen tidak valid (mengembalikan exit code `1`):

```powershell
dotnet run --project .\CekRestock.csproj -- -5
$LASTEXITCODE
```

## Kenapa solusinya begini

- **`int.TryParse`** dipilih daripada `int.Parse` agar input salah dari operator tidak menjatuhkan program dengan exception, melainkan mencetak pesan yang jelas ke `Console.Error` dan mengembalikan exit code `1`.
- **Tipe `decimal` dengan akhiran `m`** dipakai untuk harga dan nilai stok karena nilai uang tidak boleh terkena kesalahan pembulatan binary floating-point (`double`).

## Versi dependency

Memakai library dasar bawaan .NET 10 (`net10.0`).
