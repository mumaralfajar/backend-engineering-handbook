# Solusi · Latihan 2 · Konverter Muatan & Proteksi Overflow (C#)

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run --project .\KonverterMuatan.csproj -- jti-01 12 18.45
```

## Kenapa solusinya begini

- **`TryParse` + `CultureInfo.InvariantCulture`** memastikan titik desimal (`18.45`) terbaca konsisten di server Windows maupun container Linux tanpa bergantung locale OS.
- **Explicit cast `checked((long)...)` dan `checked((int)...)`** menjaga agar lonjakan input ekstrem memicu `OverflowException` dan mengembalikan exit code `2`, bukan wraparound diam-diam menjadi angka negatif.
