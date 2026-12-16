# Solusi · Latihan 4 · Jebakan Deadlock (`.Result`/`.Wait()`) dan `ConfigureAwait(false)`

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet test .\CekBatchGudangCli.csproj
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 4 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `CekBatchGudangCli.csproj`
- `Program.cs`
