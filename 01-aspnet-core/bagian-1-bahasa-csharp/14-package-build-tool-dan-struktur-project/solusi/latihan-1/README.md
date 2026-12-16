# Solusi · Latihan 1 · Solution (`.slnx`) dan Project (`.csproj`) SDK-Style

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet test .\src\Gudang.App\Gudang.App.csproj
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 1 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `Gudang.slnx`
- `src/Gudang.App/Gudang.App.csproj`
- `src/Gudang.App/Program.cs`
- `src/Gudang.Domain/Gudang.Domain.csproj`
- `src/Gudang.Domain/StokBarang.cs`
