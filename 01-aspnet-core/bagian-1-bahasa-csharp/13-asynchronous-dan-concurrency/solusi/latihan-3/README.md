# Solusi · Latihan 3 · `CancellationToken` (Pembatalan Kooperatif)

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet test .\ChannelAsyncStream.csproj
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 3 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `ChannelAsyncStream.csproj`
- `Program.cs`
