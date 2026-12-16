# Solusi · Latihan 2 · NuGet dan Semantic Versioning (SemVer)

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet test .\KatalogCpm.csproj
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 2 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `Directory.Build.props`
- `Directory.Packages.props`
- `KatalogCpm.csproj`
- `Program.cs`
