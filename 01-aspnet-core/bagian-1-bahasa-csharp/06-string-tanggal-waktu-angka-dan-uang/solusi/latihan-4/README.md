# Solusi · Latihan 4 · Validator CLI faktur berbasis GeneratedRegex dan timeout ReDoS

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet test .\ValidasiRegexFakturCli.csproj
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 4 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `Program.cs`
- `ValidasiRegexFakturCli.csproj`
