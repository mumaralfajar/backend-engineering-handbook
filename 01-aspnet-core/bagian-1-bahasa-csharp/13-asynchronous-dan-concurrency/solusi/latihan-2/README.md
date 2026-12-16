# Solusi · Latihan 2 · `Task<T>`, `ValueTask<T>`, `Task.WhenAll`, dan `Task.WhenAny`

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet test .\ThreadSafetyLockInterlocked.csproj
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 2 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `Program.cs`
- `ThreadSafetyLockInterlocked.csproj`
