# Solusi · Latihan 4 · Test Double (Dummy, Stub, Fake, Spy, Mock) dengan NSubstitute dan `TimeProvider`

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet test .\src\Latihan4.Domain\Latihan4.Domain.csproj
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 4 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `Latihan4Coverage.slnx`
- `src/Latihan4.Domain/DiskonGrosir.cs`
- `src/Latihan4.Domain/Latihan4.Domain.csproj`
- `tests/Latihan4.Tests/DiskonGrosirTests.cs`
- `tests/Latihan4.Tests/Latihan4.Tests.csproj`
